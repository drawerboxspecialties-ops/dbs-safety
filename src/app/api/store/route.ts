import { NextResponse } from "next/server";
import { readShopStore, storeBackend, updateShopStore } from "@/lib/server-store";
import type { Employee } from "@/lib/employees";
import type { Topic, TopicId } from "@/lib/topics";

export const runtime = "nodejs";

export async function GET() {
  const store = await readShopStore();
  return NextResponse.json({
    ...store,
    backend: storeBackend(),
  });
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as {
    crew?: Employee[];
    topics?: Topic[];
    schedule?: Record<string, TopicId>;
    moreTopics?: Record<string, TopicId[]>;
  };
  const saved = await updateShopStore((current) => ({
    ...current,
    crew: body.crew ?? current.crew,
    topics: body.topics ?? current.topics,
    schedule: body.schedule ?? current.schedule,
    moreTopics: body.moreTopics ?? current.moreTopics,
  }));
  return NextResponse.json({
    ...saved,
    backend: storeBackend(),
  });
}
