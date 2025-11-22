import { NextResponse } from "next/server";
import { resolveProviders } from "@/lib/providers";

export const dynamic = "force-dynamic";

export async function GET(): Promise<NextResponse> {
  return NextResponse.json({
    providers: resolveProviders().map((provider) => ({
      id: provider.id,
      label: provider.label,
      envKey: provider.envKey,
      models: provider.models,
      hasServerKey: provider.hasServerKey,
      docsUrl: provider.docsUrl
    }))
  });
}
