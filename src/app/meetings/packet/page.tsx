"use client";

import { PageChrome } from "@/components/page-chrome";
import { PageFrame } from "@/components/page-frame";
import { PdfFrame } from "@/components/pdf-frame";
import { useMeeting } from "@/lib/meeting-store";
import { packetUrl } from "@/lib/packet";
import { getTopic } from "@/lib/topics";
import { useShopStore } from "@/lib/use-shop-store";

export default function PacketPage() {
  const { meeting, ready } = useMeeting();
  const shop = useShopStore();
  const topic = getTopic(meeting.topic, shop.store.topics);
  const href = packetUrl(topic.pdf);

  if (!ready) {
    return (
      <PageFrame>
        <p className="text-muted-foreground">Loading packet…</p>
      </PageFrame>
    );
  }

  return (
    <PageFrame fill>
      <PageChrome title={topic.title} />

      {href ? (
        <PdfFrame
          pdf={topic.pdf}
          title={`${topic.title} PDF`}
          className="min-h-0 w-full flex-1 rounded-2xl border bg-white"
        />
      ) : (
        <div className="glass-panel rounded-2xl p-4">
          <p>No PDF on this topic.</p>
        </div>
      )}
    </PageFrame>
  );
}
