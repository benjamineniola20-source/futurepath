import { withSupabase } from "npm:@supabase/server";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

type AlocQuestion = {
  id?: string;
  text?: string;
  options?: Record<string,string> | string[];
  correctAnswer?: string;
  subject?: string;
  year?: number;
  metadata?: { topic?: string; explanation?: string };
};

function json(body: unknown, status = 200) {
  return Response.json(body, { status, headers: cors });
}

function optionList(value: AlocQuestion["options"]): string[] {
  if (Array.isArray(value)) return value.slice(0, 4).map(String);
  if (value && typeof value === "object") {
    const options = value as Record<string, string>;
    return ["a", "b", "c", "d"].map((key) => String(options[key] ?? ""));
  }
  return [];
}

function answerIndex(value: unknown): number {
  const answer = String(value ?? "").trim().toLowerCase();
  return ["a", "b", "c", "d"].indexOf(answer);
}

Deno.serve(withSupabase({ auth: "user" }, async (req, ctx) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Method not allowed." }, 405);

  try {
    const { data: authData, error: authError } = await ctx.supabase.auth.getUser();
    if (authError || !authData.user) return json({ error: "Please sign in to retrieve practice questions." }, 401);

    const { data: profile, error: profileError } = await ctx.supabase
      .from("profiles").select("role").eq("id", authData.user.id).maybeSingle();
    if (profileError) return json({ error: "Could not verify your account role." }, 500);
    if (!profile || !["student", "admin"].includes(profile.role)) {
      return json({ error: "This account cannot retrieve student practice questions." }, 403);
    }

    const body = await req.json().catch(() => ({})) as Record<string, unknown>;
    const subjectId = String(body.subjectId ?? "").trim();
    const count = Number(body.count ?? 10);
    const year = body.year === null || body.year === undefined || body.year === ""
      ? null : Number(body.year);

    if (!subjectId) return json({ error: "Choose a subject first." }, 400);
    if (!Number.isInteger(count) || count < 1 || count > 40) {
      return json({ error: "Question count must be between 1 and 40." }, 400);
    }
    if (year !== null && (!Number.isInteger(year) || year < 1990 || year > 2030)) {
      return json({ error: "Choose a valid examination year." }, 400);
    }

    const { data: subject, error: subjectError } = await ctx.supabase
      .from("subjects").select("id,name,slug").eq("id", subjectId).maybeSingle();
    if (subjectError) return json({ error: "Could not verify the selected subject." }, 500);
    if (!subject?.slug) return json({ error: "That subject is not available in the question catalogue." }, 404);

    const apiKey = Deno.env.get("ALOC_API_KEY");
    if (!apiKey) {
      return json({
        error: "The question provider is not connected yet. Add ALOC_API_KEY to Supabase Edge Function secrets after the developer trial is approved.",
        providerConfigured: false,
      }, 503);
    }

    const base = "https://dev.aloc.com.ng/api/v1";
    let endpoint: string;
    let init: RequestInit;
    if (count <= 10) {
      const params = new URLSearchParams({
        subject: subject.slug,
        examType: "jamb",
        country: "NG",
        limit: String(count),
        random: "true",
        contentSource: "historical",
      });
      if (year !== null) params.set("year", String(year));
      endpoint = base + "/questions?" + params.toString();
      init = { method: "GET", headers: { "X-API-Key": apiKey } };
    } else {
      endpoint = base + "/assessments/generate";
      init = {
        method: "POST",
        headers: { "X-API-Key": apiKey, "Content-Type": "application/json" },
        body: JSON.stringify({
          subject: subject.slug,
          examType: "jamb",
          preset: "jamb_standard_40",
          shuffleOptions: true,
          contentSource: "historical",
        }),
      };
    }

    const upstream = await fetch(endpoint, init);
    const payload = await upstream.json().catch(() => ({})) as {
      data?: AlocQuestion[] | { questions?: AlocQuestion[] };
      meta?: { tier?: string; creditsUsed?: number; creditsRemaining?: number };
      error?: { message?: string };
      message?: string;
    };
    if (!upstream.ok) {
      console.error("ALOC question request failed", upstream.status);
      const message = upstream.status === 401 ? "The question provider rejected its API key."
        : upstream.status === 403 ? "The question provider plan does not allow this request."
        : upstream.status === 429 ? "The question provider is temporarily rate-limiting requests. Try again shortly."
        : "The question provider could not return questions right now.";
      return json({ error: message, providerStatus: upstream.status }, upstream.status === 429 ? 429 : 502);
    }

    const raw = Array.isArray(payload.data) ? payload.data
      : Array.isArray(payload.data?.questions) ? payload.data.questions : [];
    const questions = raw.map((item) => {
      const options = optionList(item.options);
      const correct = answerIndex(item.correctAnswer);
      if (!item.id || !item.text || options.length !== 4 || options.some((x) => !x) || correct < 0) return null;
      return {
        id: String(item.id),
        subject_id: subject.id,
        topic_id: null,
        topic_title: item.metadata?.topic ?? null,
        question_text: String(item.text),
        options,
        correct_option: correct,
        explanation: String(item.metadata?.explanation ?? ""),
        exam_type: "UTME",
        exam_year: item.year ?? year,
        source_label: payload.meta?.tier === "free" ? "Powered by ALOC API" : "ALOC historical question",
      };
    }).filter((item): item is NonNullable<typeof item> => item !== null);

    if (!questions.length) return json({ error: "The provider returned no usable questions for this subject. Try another year or subject." }, 404);

    return json({
      questions,
      provider: "ALOC",
      attributionRequired: payload.meta?.tier === "free",
      creditsUsed: payload.meta?.creditsUsed ?? null,
      creditsRemaining: payload.meta?.creditsRemaining ?? null,
    });
  } catch (error) {
    console.error("ScholarStep question provider error", error);
    return json({ error: "Could not retrieve questions. Please try again." }, 500);
  }
}));
