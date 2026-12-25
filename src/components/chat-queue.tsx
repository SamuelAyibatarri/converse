import { ScrollArea } from "./ui/scroll-area"
import { useEffect, useState } from 'react';
import { useTriggerStore, UseAgentChatState, UseAgentDashboardState } from '@/lib/zus';
import { HTTP_API_URL } from "@/lib/data";
import * as data from "@/components/data"
import { Button } from "@/components/ui/button";

/// Types
interface QueueItemData {
  id: string;
  name: string;
  profilePicUrl: string;
  waitTime: string;
  waitTimestamp: number;
  waitLevel: 'low' | 'medium' | 'high';
  messagePreview: string;
  threadId: string;
}

// --- CHILD COMPONENTS ---

interface QueueItemProps {
  item: QueueItemData;
  onAccept: () => void;
  threadId: string;
}

function QueueItem({ item, onAccept, threadId }: QueueItemProps) {
  /// Map wait levels to their corresponding Tailwind classes
  const waitTimeClasses = {
    high: 'text-red-500 dark:text-red-400',
    medium: 'text-amber-500 dark:text-amber-400',
    low: 'text-green-500 dark:text-green-400',
  };

  function threadIdconnected(itemId: string): boolean {
    if (threadId === "random") return false;
    return threadId === itemId
  }

  return (
    <div className="flex flex-col lg:h-19 sm:flex-row gap-4 bg-background pl-3 pr-3 pt-2 pb-2 justify-between items-center rounded-xl border border-border mb-2">
      <div className="flex items-center gap-4 w-full">
        <div
          className="bg-center bg-no-repeat aspect-square bg-cover rounded-full h-10 w-10"
          aria-label={`${item.name}'s profile picture`}
          style={{ backgroundImage: `url("${item.profilePicUrl}")` }}
        ></div>
        <div className="flex-1 overflow-hidden">
          {' '}
          {/* Added overflow-hidden for long names */}
          <p className="text-base font-semibold text-gray-900 dark:text-white truncate">
            {item.name}
          </p>
          <p className={`text-sm font-normal ${waitTimeClasses[item.waitLevel]}`}>
            Wait Time: {item.waitTime}
          </p>
          <p className="text-sm font-normal text-gray-500 dark:text-gray-400 truncate mt-1">
            {item.messagePreview}
          </p>
        </div>
      </div>
      <div className="shrink-0 w-full sm:w-auto">
        <Button
          onClick={onAccept}
          className="flex w-full sm:w-auto min-w-16 cursor-pointer items-center justify-center overflow-hidden rounded-lg h-10 px-4 bg-primary text-white text-sm font-medium leading-normal hover:bg-primary/90 transition-colors"
          disabled={threadIdconnected(item.threadId)}
        >
          <span className="truncate">{threadId === item.threadId ? "Connected" : "Connect"}</span>
        </Button>
      </div>
    </div>
  );
}

/// ::::::: PARENT COMPONENT ::::::::

export default function QueueSection() {
  const [queueData, setQueueData] = useState<data.QueueItem[]>([]);
  const [queueItems, setQueueItems] = useState<QueueItemData[]>([]);
  const [_userData, setUserData] = useState<data.APIResponseUserData>(data.defaultAPIResponseUserData);
  const [sortOrder, setSortOrder] = useState<'oldest' | 'newest'>('oldest');

  /// Load user data from localStorage
  async function loadUserData(): Promise<boolean> {
    const raw = localStorage.getItem("user_data") ?? "";
    if (!raw) return false;
    const parsed = JSON.parse(raw);
    if (parsed) {
      setUserData(parsed);
      return true;
    }
    return false;
  }

  useEffect(() => {
    async function init() {
      const loaded = await loadUserData();
      if (!loaded) return;
      await fetchQueue();
    }
    init();
  }, []);

  useEffect(() => {
    function formatSince(epochSeconds: number): string {
        const now = Math.floor(Date.now()/1000);
        const old = Math.floor(epochSeconds/1000);
        const diff = now - old;

        const h = Math.floor(diff/3600);
        const m = Math.floor(diff/60);
        const s = diff % 60;

        if (h > 0) return `${h}:${m}:${s} hrs`;
        if (m > 0) return `${m}:${s} mins`;
        return `${s} sec`;
      }
    const data = queueData.map((x) => {
      const d: QueueItemData =   {
          id: x.customer_id,
          name: x.customer_name,
          profilePicUrl: 'https://lh3.googleusercontent.com/aida-public/AB6AXuBbWuFpe2LETiEuICL1-NbOlxcaN1n4VnkDPbdalR6WsOlUc7sjbnLsFWs8lBJardxmmyCgv8NS7UHyMz6iQGSNo4YiT_SGCd4t3NI9j46MV6JN7thedQBXbLV64-1y9z7A9ZlQsOWoNW9ZphKRPniQUX90xwYccps7ZRvuNM0cTjGHpNaePygHD18hA9veUwqlgY_-bAvTaz7EcdUH2TeA9qgVdCIJD7vcVERAZTv5zNuBT9YXSC_MEXXaJbI7OHRhXuf2tYWa3pI0',
          waitTime: formatSince(x.wait_time),
          waitTimestamp: x.wait_time,
          waitLevel: 'high',
          messagePreview: "Hi, I'm having trouble with my recent order...",
          threadId: x.thread_id,
      };

      return d;
    })
    setQueueItems(data);
  }, [queueData])

  async function fetchQueue() {
    const raw = localStorage.getItem("user_data") ?? "";
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (!parsed || !parsed.userData || !parsed.token) return;

    const fetchData = async () => {
      try {
        const url = `${HTTP_API_URL}/api/getagentspecificqueue/${parsed.userData.id}`;
        console.log('[Queue] fetching from:', url)
        const response = await fetch(url, {
          headers: {
            "Authorization": `Bearer ${parsed.token}`
          }
        });
        console.log('[Queue] response status:', response.status)
        if (!response.ok) return;
        const responseParsed = await response.json() as data.QueueResponse;
        console.log('[Queue] responseParsed:', JSON.stringify(responseParsed))
        setQueueData(responseParsed.queueData);
      } catch (error) {
        console.error('Error fetching data:', error);
      }
    };

    await fetchData();

    const intervalId = setInterval(fetchData, 60000);

    return () => clearInterval(intervalId);
  }

  /// Zustand
  const triggerConnectWs = useTriggerStore((state) => state.triggerConnectWs);
  const updateCurrentThreadIdAndCustomerIdInGlobalState = UseAgentChatState((state) => state.update)
  const currentThreadIdZus = UseAgentChatState((state) => state.currentThreadId);

  const handleAcceptChat = async (_itemId: string, customerId: string, threadId: string) => {
    try {
      const raw = localStorage.getItem("user_data") ?? "";
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (!parsed || !parsed.token) return;

      const res = await fetch(`${HTTP_API_URL}/api/acceptqueue`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${parsed.token}`,
        },
        body: JSON.stringify({ customerId, threadId }),
      });
      if (!res.ok) {
        console.error("Failed to accept queue item:", await res.text());
        return;
      }
      triggerConnectWs();
      updateCurrentThreadIdAndCustomerId(customerId, threadId);
      UseAgentDashboardState.getState().updateState("chat-page");
    } catch (error) {
      console.error("Failed to accept queue item:", error);
    }
  };

  async function updateCurrentThreadIdAndCustomerId(customerId: string, threadId: string) {
      updateCurrentThreadIdAndCustomerIdInGlobalState(customerId, threadId);
  }

  const sortedItems = [...queueItems].sort((a, b) =>
    sortOrder === 'oldest' ? a.waitTimestamp - b.waitTimestamp : b.waitTimestamp - a.waitTimestamp
  );

  return (
    <div className="p-0">
      <div className="flex flex-wrap justify-between items-center gap-4 mb-3">
        <h1 className="text-xl font-semibold tracking-tight text-gray-900 dark:text-white">
          Queue ({queueItems.length})
        </h1>
        <button
          onClick={() => setSortOrder(prev => prev === 'oldest' ? 'newest' : 'oldest')}
          className="flex h-10 shrink-0 items-center justify-center gap-x-2 rounded-lg bg-background border border-border pl-4 pr-2 hover:bg-accent transition-colors cursor-pointer"
        >
          <p className="text-sm font-medium text-gray-700 dark:text-gray-300">
            Sort by: {sortOrder === 'oldest' ? 'Oldest First' : 'Newest First'}
          </p>
        </button>
      </div>

      {/* Chat Queue List */}
      <div className="flex flex-col h-[76vh]">
          <ScrollArea className="grow rounded-xl flex"   
        style={{
            height: '50%',
            overflowY: 'auto'
          }}>
        {sortedItems.length > 0 ? (
          sortedItems.map((item) => (
            <QueueItem
              key={item.id}
              item={item}
              threadId={currentThreadIdZus}
              onAccept={() => handleAcceptChat(item.id, item.id, item.threadId)}
            />
          ))
        ) : (
          <p className="text-center text-gray-500 dark:text-gray-400 py-8">
            The queue is empty.
          </p>
        )}
              </ScrollArea>
      </div>
    </div>
  );
}