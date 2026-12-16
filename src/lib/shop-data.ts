import { EMPLOYEES, type Employee } from "@/lib/employees";
import { TOPICS, type Topic, type TopicId } from "@/lib/topics";

export type MonthKey = string;

export type ShopStore = {
  crew: Employee[];
  topics: Topic[];
  schedule: Record<MonthKey, TopicId>;
  /** Extra talk files on a month, after the first one in `schedule`. */
  moreTopics: Record<MonthKey, TopicId[]>;
  currentMonth: MonthKey;
  currentTopic: TopicId;
  lastCronAt: string;
  updatedAt: string;
};

export function monthKey(date = new Date()): MonthKey {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
}

export function topicForMonth(key: MonthKey): TopicId {
  const month = Number(key.slice(5, 7));
  return month % 2 === 1 ? "ppe" : "material-handling";
}

export function fillSchedule(schedule: Record<MonthKey, TopicId>) {
  return { ...schedule };
}

export function monthTopic(
  schedule: Record<MonthKey, TopicId>,
  month: MonthKey,
) {
  return schedule[month] || "";
}

function cleanTopicIds(value: unknown): TopicId[] {
  if (!Array.isArray(value)) return [];
  return value.filter((id): id is string => typeof id === "string" && Boolean(id));
}

export function monthTopics(
  schedule: Record<MonthKey, TopicId>,
  moreTopics: Record<MonthKey, TopicId[]> | undefined,
  month: MonthKey,
) {
  const extra = cleanTopicIds(moreTopics?.[month]);
  return [...new Set([schedule[month] || "", ...extra].filter(Boolean))];
}

/** Add a talk to a month. The first talk stays the month's main one. */
export function addTopicToMonth(
  schedule: Record<MonthKey, TopicId>,
  moreTopics: Record<MonthKey, TopicId[]>,
  month: MonthKey,
  topicId: TopicId,
) {
  const ids = monthTopics(schedule, moreTopics, month);
  if (!topicId || ids.includes(topicId)) {
    return { schedule, moreTopics };
  }
  if (!schedule[month]) {
    return { schedule: { ...schedule, [month]: topicId }, moreTopics };
  }
  return {
    schedule,
    moreTopics: {
      ...moreTopics,
      [month]: [...(moreTopics[month] || []), topicId],
    },
  };
}

/** Remove one talk from a month. The next file becomes the main talk. */
export function removeTopicFromMonth(
  schedule: Record<MonthKey, TopicId>,
  moreTopics: Record<MonthKey, TopicId[]>,
  month: MonthKey,
  topicId: TopicId,
) {
  const ids = monthTopics(schedule, moreTopics, month).filter(
    (id) => id !== topicId,
  );
  const nextSchedule = { ...schedule };
  const nextMore = { ...moreTopics };
  if (!ids.length) {
    delete nextSchedule[month];
    delete nextMore[month];
  } else {
    nextSchedule[month] = ids[0];
    if (ids.length > 1) nextMore[month] = ids.slice(1);
    else delete nextMore[month];
  }
  return { schedule: nextSchedule, moreTopics: nextMore };
}

/** Keep the existing talk unless the month is empty or the same talk is set again. */
export function lockTopicToMonth(
  schedule: Record<MonthKey, TopicId>,
  month: MonthKey,
  topicId: TopicId,
): Record<MonthKey, TopicId> | null {
  const current = monthTopic(schedule, month);
  if (current && current !== topicId) return null;
  return { ...schedule, [month]: topicId };
}

export function unlockMonth(
  schedule: Record<MonthKey, TopicId>,
  month: MonthKey,
) {
  const next = { ...schedule };
  delete next[month];
  return next;
}

export function removeTopicEverywhere(
  topics: Topic[],
  schedule: Record<MonthKey, TopicId>,
  topicId: TopicId,
  moreTopics: Record<MonthKey, TopicId[]> = {},
) {
  const months = new Set([
    ...Object.keys(schedule),
    ...Object.keys(moreTopics),
  ]);
  let nextSchedule = schedule;
  let nextMore = moreTopics;
  for (const month of months) {
    if (!monthTopics(nextSchedule, nextMore, month).includes(topicId)) continue;
    const removed = removeTopicFromMonth(
      nextSchedule,
      nextMore,
      month,
      topicId,
    );
    nextSchedule = removed.schedule;
    nextMore = removed.moreTopics;
  }
  return {
    topics: topics.filter((topic) => topic.id !== topicId),
    schedule: nextSchedule,
    moreTopics: nextMore,
  };
}

export function emptyShopStore(): ShopStore {
  const currentMonth = monthKey();
  return {
    crew: EMPLOYEES.map((e) => ({ ...e })),
    topics: TOPICS.map((t) => ({ ...t })),
    schedule: {},
    moreTopics: {},
    currentMonth,
    currentTopic: "",
    lastCronAt: "",
    updatedAt: new Date().toISOString(),
  };
}

export function mergeShopStore(raw: unknown): ShopStore {
  const base = emptyShopStore();
  if (!raw || typeof raw !== "object") return base;
  const data = raw as Partial<ShopStore>;
  const crew = Array.isArray(data.crew) && data.crew.length ? data.crew : base.crew;
  const topics = Array.isArray(data.topics) ? data.topics : base.topics;
  const schedule =
    data.schedule && typeof data.schedule === "object" ? { ...data.schedule } : {};
  const moreTopics: Record<MonthKey, TopicId[]> = {};
  const rawMore =
    data.moreTopics && typeof data.moreTopics === "object" ? data.moreTopics : {};
  for (const [month, ids] of Object.entries(rawMore)) {
    const clean = cleanTopicIds(ids).filter((id) => id !== schedule[month]);
    if (clean.length) moreTopics[month] = clean;
  }
  const currentMonth = data.currentMonth || monthKey();
  return {
    crew,
    topics,
    schedule,
    moreTopics,
    currentMonth,
    currentTopic: data.currentTopic || schedule[currentMonth] || "",
    lastCronAt: data.lastCronAt || "",
    updatedAt: data.updatedAt || new Date().toISOString(),
  };
}

export function formatMonthLabel(key: MonthKey) {
  const [year, month] = key.split("-").map(Number);
  return new Date(year, month - 1, 1).toLocaleDateString("en-US", {
    month: "short",
    year: "numeric",
  });
}

export function formatMonthName(key: MonthKey) {
  const [year, month] = key.split("-").map(Number);
  return new Date(year, month - 1, 1).toLocaleDateString("en-US", {
    month: "long",
  });
}

export function formatMonthShort(key: MonthKey) {
  const [year, month] = key.split("-").map(Number);
  return new Date(year, month - 1, 1).toLocaleDateString("en-US", {
    month: "short",
  });
}

export function yearMonths(year: number): MonthKey[] {
  return Array.from({ length: 12 }, (_, i) => {
    const m = String(i + 1).padStart(2, "0");
    return `${year}-${m}`;
  });
}
