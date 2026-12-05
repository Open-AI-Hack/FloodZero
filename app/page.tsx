import { Dashboard } from "@/components/dashboard/dashboard";
import { openAIKey } from "@/lib/ai/openai";

export const dynamic = "force-dynamic";

export default function Home() {
  return <Dashboard aiConfigured={Boolean(openAIKey())} />;
}
