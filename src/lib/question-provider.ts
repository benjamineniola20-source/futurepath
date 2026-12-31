import { supabase } from "./supabase";
import type { OfflineQuestion } from "./offline";

export type ProviderQuestionResult = {
  questions: OfflineQuestion[];
  provider: "ALOC";
  attributionRequired: boolean;
  creditsUsed: number | null;
  creditsRemaining: number | null;
};

async function invokeQuestionBank(body: Record<string, unknown>): Promise<ProviderQuestionResult> {
  if (!supabase) throw new Error("The learning service is not configured.");
  const { data, error } = await supabase.functions.invoke("scholarstep-question-bank", { body });
  if (error) {
    let message = error.message || "Could not connect to the question provider.";
    const context = (error as { context?: Response }).context;
    if (context && typeof context.clone === "function") {
      try {
        const payload = await context.clone().json() as { error?: string; providerStatus?: number };
        if (payload?.error) message = payload.error;
        if (payload?.providerStatus) message += " (provider status " + payload.providerStatus + ")";
      } catch { /* Keep the original connection error. */ }
    }
    throw new Error(message);
  }
  if (data?.error) throw new Error(String(data.error));
  if (!Array.isArray(data?.questions)) throw new Error("The question provider returned an unexpected response.");
  return data as ProviderQuestionResult;
}

export async function fetchProviderPracticeQuestions(
  subjectId: string,
  count = 10,
  year: number | null = null,
  examType: "UTME" | "POST_UTME" | "WAEC" | "NECO" = "UTME",
  institutionName?: string,
): Promise<ProviderQuestionResult> {
  return invokeQuestionBank({ subjectId, count, year, examType, institutionName });
}

export async function fetchProviderFullMock(subjectIds: string[]): Promise<ProviderQuestionResult> {
  return invokeQuestionBank({ mode: "full-mock", subjectIds, count: 40 });
}

export async function fetchProviderFullUtme(subjectIds: string[]): Promise<ProviderQuestionResult> {
  return invokeQuestionBank({ mode: "full-utme", subjectIds, count: 40 });
}
