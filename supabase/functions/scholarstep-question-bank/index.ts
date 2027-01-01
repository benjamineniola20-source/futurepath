import { createClient } from "npm:@supabase/supabase-js@2";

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
  institution?: string;
  institutionName?: string;
  university?: string;
  provenance?: { institution?: string; institutionName?: string; university?: string };
  year?: number;
  metadata?: { topic?: string; explanation?: string };
  hasPassage?: boolean;
  section?: string | null;
  category?: string | null;
  questionHtml?: string;
};

function json(body: unknown, status = 200) {
  return Response.json(body, { status, headers: cors });
}

function optionList(value: unknown): string[] {
  if (Array.isArray(value)) return value.slice(0, 4).map(String);
  if (value && typeof value === "object") {
    const options = value as Record<string, unknown>;
    const pick = (letter: string) => options[letter] ?? options[letter.toUpperCase()] ?? options["option" + letter.toUpperCase()] ?? options["Option " + letter.toUpperCase()] ?? "";
    return ["a", "b", "c", "d"].map((key) => String(pick(key)).trim());
  }
  return [];
}

function answerIndex(value: unknown): number {
  if (typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 3) return value;
  if (value && typeof value === "object") {
    const item = value as Record<string, unknown>;
    return answerIndex(item.letter ?? item.option ?? item.answer ?? item.value);
  }
  let answer = String(value ?? "").trim().toLowerCase();
  if (answer.startsWith("option")) answer = answer.slice(6).trim();
  const first = answer[0];
  if (["a", "b", "c", "d"].includes(first) && (answer.length === 1 || [".", ")", ":", " "].includes(answer[1]))) {
    return ["a", "b", "c", "d"].indexOf(first);
  }
  if (/^[0-3]$/.test(answer)) return Number(answer);
  return -1;
}

function questionRows(payload: Record<string, unknown>): AlocQuestion[] {
  const data = payload.data as Record<string, unknown> | AlocQuestion[] | undefined;
  const candidates = Array.isArray(data) ? data
    : data && typeof data === "object" && Array.isArray(data.questions) ? data.questions
    : data && typeof data === "object" && Array.isArray(data.items) ? data.items
    : Array.isArray(payload.questions) ? payload.questions
    : Array.isArray(payload.results) ? payload.results
    : Array.isArray(payload.items) ? payload.items : [];
  return candidates as AlocQuestion[];
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Method not allowed." }, 405);

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const supabaseKey = Deno.env.get("SUPABASE_ANON_KEY") || Deno.env.get("SUPABASE_PUBLISHABLE_KEY");
    const authorization = req.headers.get("Authorization");
    if (!supabaseUrl || !supabaseKey) return json({ error: "The question service is not configured correctly. Please contact support." }, 503);
    if (!authorization?.startsWith("Bearer ")) return json({ error: "Please sign in to retrieve practice questions." }, 401);
    const supabase = createClient(supabaseUrl, supabaseKey, {
      global: { headers: { Authorization: authorization } },
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
    const { data: authData, error: authError } = await supabase.auth.getUser();
    if (authError || !authData.user) return json({ error: "Please sign in to retrieve practice questions." }, 401);

    const { data: profile, error: profileError } = await supabase
      .from("profiles").select("role").eq("id", authData.user.id).maybeSingle();
    if (profileError) return json({ error: "Could not verify your account role." }, 500);
    if (!profile || !["student", "admin"].includes(profile.role)) {
      return json({ error: "This account cannot retrieve student practice questions." }, 403);
    }

    const body = await req.json().catch(() => ({})) as Record<string, unknown>;
    const subjectId = String(body.subjectId ?? "").trim();
    const count = Number(body.count ?? 10);
    const mode = String(body.mode ?? "subject").trim();
    const subjectIds = Array.isArray(body.subjectIds) ? body.subjectIds.map((id) => String(id)) : [];
    const year = body.year === null || body.year === undefined || body.year === ""
      ? null : Number(body.year);
    const requestedExamType = String(body.examType ?? "UTME").toUpperCase();
    // ScholarStep labels the exam UTME; ALOC identifies the same examination as JAMB.
    // Sending "utme" upstream produces a provider 404 because it is not a supported examType.
    const providerExamType = requestedExamType === "UTME" ? "jamb"
      : requestedExamType === "POST_UTME" ? "post_utme" : requestedExamType.toLowerCase();
    const institutionName = String(body.institutionName ?? "").trim();
    if (!["UTME", "POST_UTME", "WAEC", "NECO"].includes(requestedExamType)) return json({ error: "Choose UTME, Post-UTME, WAEC or NECO." }, 400);
    if (requestedExamType === "POST_UTME" && !institutionName) return json({ error: "Choose the university for your Post-UTME practice." }, 400);

    if (!["full-mock", "full-utme"].includes(mode) && !subjectId) return json({ error: "Choose a subject first." }, 400);
    if (["full-mock", "full-utme"].includes(mode) && (subjectIds.length !== 4 || new Set(subjectIds).size !== 4)) return json({ error: "A UTME paper needs four different subjects, including Use of English." }, 400);
    if (!Number.isInteger(count) || count < 1 || count > (requestedExamType === "WAEC" ? 50 : 15)) {
      return json({ error: requestedExamType === "WAEC" ? "WAEC requests support up to 50 questions." : "This examination supports up to 15 questions per subject request." }, 400);
    }
    if (year !== null && (requestedExamType === "POST_UTME" || count > 15 || !Number.isInteger(year) || year < 1990 || year > 2030)) {
      return json({ error: "Year-specific provider requests currently support up to 15 questions." }, 400);
    }

    const { data: subject, error: subjectError } = ["full-mock", "full-utme"].includes(mode)
      ? await supabase.from("subjects").select("id,name,slug").in("id", subjectIds)
      : await supabase.from("subjects").select("id,name,slug").eq("id", subjectId).maybeSingle();
    if (subjectError) return json({ error: "Could not verify the selected subject(s)." }, 500);
    const fetchedSubjects = Array.isArray(subject) ? subject : subject ? [subject] : [];
    const subjectList = ["full-mock", "full-utme"].includes(mode)
      ? subjectIds.map((id) => fetchedSubjects.find((item) => item.id === id)).filter((item): item is NonNullable<typeof item> => Boolean(item))
      : fetchedSubjects;
    if (["full-mock", "full-utme"].includes(mode)) {
      const english = subjectList.filter((item) => item.name.toLowerCase().includes("use of english"));
      if (subjectList.length !== 4 || english.length !== 1 || subjectList.some((item) => !item.slug)) {
        return json({ error: "Select Use of English and three valid UTME subjects." }, 400);
      }
    } else if (!subjectList[0]?.slug) {
      return json({ error: "That subject is not available in the question catalogue." }, 404);
    }

    const apiKey = Deno.env.get("ALOC_API_KEY");
    if (!apiKey) {
      return json({
        error: "The question provider is not connected yet. Add ALOC_API_KEY to Supabase Edge Function secrets after the developer trial is approved.",
        providerConfigured: false,
      }, 503);
    }

    const base = "https://dev.aloc.com.ng/api/v1";
    const providerSubjectSlug = (item: {id:string;name:string;slug:string}) => {
      const normalized = item.slug.toLowerCase().replace(/[_\\s]+/g, "-");
      const normalizedName = item.name.toLowerCase().replace(/[_\\s]+/g, "-");
      // ALOC catalog uses "english-language" for English, while local catalog
      // installations may call the same subject "Use of English".
      if (["use-of-english", "use-of-english-language", "english", "english-language"].includes(normalized)
        || ["use-of-english", "use-of-english-language", "english", "english-language"].includes(normalizedName)) {
        return "english-language";
      }
      return item.slug;
    };
    const fetchSet = async (item: {id:string;name:string;slug:string}, preset?: string) => {
      const alocSubject = providerSubjectSlug(item);
      const generated = (providerExamType === "jamb" && (mode === "full-mock" || mode === "full-utme" || count > 10)) || (providerExamType === "waec" && count > 15);
      let endpoint: string;
      let init: RequestInit;
      if (generated) {
        endpoint = base + "/assessments/generate";
        init = {
          method: "POST",
          headers: { "X-API-Key": apiKey, "Content-Type": "application/json" },
          body: JSON.stringify({
            subject: alocSubject,
            examType: providerExamType,
            preset: preset || (providerExamType === "waec" ? "waec_standard_50" : count > 10 ? "jamb_standard_40" : "micro_test_10"),
            shuffleOptions: true,
            seed: crypto.randomUUID(),
            contentSource: "historical",
          }),
        };
      } else {
        const params = new URLSearchParams({
          subject: alocSubject,
          examType: providerExamType,
          country: "NG",
          limit: String(Math.min(count, 15)),
          ...(count <= 10 ? { random: "true" } : {}),
          contentSource: "historical",
        });
        if (year !== null) params.set("year", String(year));
        endpoint = base + "/questions?" + params.toString();
        init = { method: "GET", headers: { "X-API-Key": apiKey } };
      }
      const upstream = await fetch(endpoint, init);
      const payload = await upstream.json().catch(() => ({})) as {
        data?: AlocQuestion[] | { questions?: AlocQuestion[] };
        meta?: { tier?: string; creditsUsed?: number; creditsRemaining?: number };
      };
      if (!upstream.ok) {
        const failure = payload as unknown as Record<string, unknown>;
        const diagnostic = {
          status: upstream.status,
          path: endpoint.slice(base.length),
          subject: alocSubject,
          examType: providerExamType,
          mode,
          preset: preset ?? null,
          error: typeof failure.error === "string" ? failure.error.slice(0, 80) : null,
          diagnosticCode: typeof failure.diagnosticCode === "string" ? failure.diagnosticCode.slice(0, 80) : null,
          message: typeof failure.message === "string" ? failure.message.slice(0, 180) : null,
        };
        console.error("ALOC provider rejected request", JSON.stringify(diagnostic));
        throw new Error("PROVIDER_STATUS_" + upstream.status);
      }
      const raw = questionRows(payload as Record<string, unknown>);
      const rejected = { missingText: 0, missingOptions: 0, missingAnswer: 0 };
      const questions = raw.map((item, index) => {
        const rawItem = item as AlocQuestion & Record<string, unknown>;
        const textValue = rawItem.text ?? rawItem.questionHtml ?? rawItem.questionText ?? rawItem.question ?? rawItem.prompt;
        const options = optionList(rawItem.options ?? rawItem.choices ?? rawItem.answers);
        const correct = answerIndex(rawItem.correctAnswer ?? rawItem.correctOption ?? rawItem.correct_option ?? rawItem.answerKey ?? rawItem.answer);
        if (!textValue) { rejected.missingText++; return null; }
        if (options.length !== 4 || options.some((x) => !x)) { rejected.missingOptions++; return null; }
        if (correct < 0) { rejected.missingAnswer++; return null; }
        return {
          id: String(rawItem.id ?? rawItem.questionId ?? crypto.randomUUID()),
          subject_id: "",
          topic_id: null,
          topic_title: rawItem.metadata?.topic ?? null,
          question_text: String(textValue),
          passage_text: rawItem.hasPassage ? String(rawItem.section ?? "") : "",
          passage_category: rawItem.category ?? null,
          options,
          correct_option: correct,
          explanation: String(rawItem.metadata?.explanation ?? rawItem.explanation ?? ""),
          exam_type: requestedExamType,
          exam_year: rawItem.year ?? year,
          institution_name: requestedExamType === "POST_UTME" ? String(rawItem.institution ?? rawItem.institutionName ?? rawItem.university ?? rawItem.metadata?.institution ?? rawItem.provenance?.institution ?? rawItem.provenance?.institutionName ?? rawItem.provenance?.university ?? "") || null : null,
          source_label: payload.meta?.tier === "free" ? "Powered by ALOC API" : "ALOC historical question",
        };
      }).filter((item): item is NonNullable<typeof item> => item !== null);
      console.log("ALOC question normalization", JSON.stringify({ subject: item.slug, rawCount: raw.length, acceptedCount: questions.length, rejected }));
      if (questions.length < count) {
        return { questions, tier: payload.meta?.tier ?? null, used: payload.meta?.creditsUsed ?? 0, remaining: payload.meta?.creditsRemaining ?? null };
      }
      return { questions, tier: payload.meta?.tier ?? null, used: payload.meta?.creditsUsed ?? 0, remaining: payload.meta?.creditsRemaining ?? null };
    };

    try {
      let questions: Record<string, unknown>[] = [];
      let tiers: (string | null)[] = [];
      let creditsUsed = 0;
      let creditsRemaining: number | null = null;
      if (["full-mock", "full-utme"].includes(mode)) {
        const english = subjectList.find((item) => item.name.toLowerCase().includes("use of english"))!;
        const electives = subjectList.filter((item) => item.id !== english.id);
        const bySubject = [english, ...electives];
        const expectedCounts = mode === "full-utme" ? [60, 40, 40, 40] : [10, 10, 10, 10];
        const sets = mode === "full-utme"
          ? await Promise.all([fetchSet(english, "jamb_english_60"), ...electives.map((item) => fetchSet(item, "jamb_standard_40"))])
          : await Promise.all(bySubject.map((item) => fetchSet(item, "micro_test_10")));
        if (sets.some((set, index) => set.questions.length < expectedCounts[index])) {
          return json({ error: mode === "full-utme" ? "ALOC did not return the complete 180-question UTME paper. No incomplete exam was started." : "ALOC did not return all 40 questions for the Quick Mock. No incomplete mock was started." }, 502);
        }
        questions = sets.flatMap((set, index) => set.questions.slice(0, expectedCounts[index]).map((q) => ({
          ...q, subject_id: bySubject[index].id,
        })));
        tiers = sets.map((set) => set.tier);
        creditsUsed = sets.reduce((sum, set) => sum + set.used, 0);
        creditsRemaining = sets.find((set) => set.remaining !== null)?.remaining ?? null;
      } else {
        const set = await fetchSet(subjectList[0]);
        if (set.questions.length < count) {
          return json({
            error: "ALOC returned " + set.questions.length + " complete questions out of " + count + " requested. No incomplete practice was started.",
            message: "The question provider returned an incomplete set for this subject. Please try again shortly; your attempt has not started."
          }, 502);
        }
        questions = set.questions.slice(0, count).map((q) => ({ ...q, subject_id: subjectList[0].id }));
        tiers = [set.tier]; creditsUsed = set.used; creditsRemaining = set.remaining;
      }
      // The upstream Post-UTME request already includes the chosen institution. Do not
      // discard valid questions when the provider labels that institution with an alias.
      if (!questions.length) return json({ error: "The provider returned no usable questions for the selected subject(s). Check that the selected exam and institution have available questions." }, 404);
      return json({
        questions,
        provider: "ALOC",
        attributionRequired: tiers.includes("free"),
        creditsUsed,
        creditsRemaining,
        note: mode === "full-utme" ? "Full UTME: 60 Use of English + 40 questions in each of three selected electives." : mode === "full-mock" ? "Quick Mock: 10 questions in each of four selected subjects." : null,
      });
    } catch (error) {
      const detail = error instanceof Error ? error.message : "";
      const status = Number(detail.replace("PROVIDER_STATUS_", ""));
      console.error("ALOC question request failed", status || "unknown");
      const message = status === 400 ? "The question provider rejected the selected subject or request format. Please try another subject."
        : status === 401 ? "The question provider rejected its API key."
        : status === 403 ? "The question provider's current plan or API access does not allow this request."
        : status === 404 ? "The provider could not find a matching question set for this subject and exam. Try another subject."
        : status === 429 ? "The question provider is temporarily rate-limiting requests. Try again shortly."
        : "The question provider could not return questions right now.";
      const studentMessage = status === 403
        ? "The question provider has declined this request because its current plan or access key does not permit it. This is a provider-side issue, not your ScholarStep account. Please try again later or contact support."
        : status === 404
          ? "There is no available question set for this subject and exam yet. Please choose another subject."
          : status === 429
            ? "The question provider is busy. Please try again shortly."
            : "Online questions are temporarily unavailable. Please try again later.";
      return json({ error: status === 404
        ? "We don't have a question set for that subject and exam yet. Please choose another subject."
        : status === 429
          ? "Online questions are busy right now. Please try again shortly."
          : "Online questions are temporarily unavailable. Please try again later.", message: studentMessage }, status === 429 ? 429 : 502);
    }

  } catch (error) {
    console.error("ScholarStep question provider error", error);
    return json({ error: "Could not retrieve questions. Please try again." }, 500);
  }
});
