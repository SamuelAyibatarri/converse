import { useEffect, useState, useRef } from "react"
import { ScrollArea } from "@/components/ui/scroll-area"
import type { FormEvent } from "react"
import { Button } from "./ui/button"
import { Input } from "./ui/input"
import { InputFile } from "./file-input"
import {
  ChatList,
  ChatBubble,
  ChatBubbleAvatar,
  ChatBubbleMessage,
  ChatBubbleAvatarImage,
  ChatBadge
} from "./ui/chat"
import { EmptyOutline } from "./no-active-chat"
import { Send } from "lucide-react"
import * as data from "./data"
import { formatShortTime } from "./utils"
import { HTTP_API_URL } from "@/lib/data"
import { useTriggerStore, UseAgentChatState, UseAgentDashboardState } from "@/lib/zus"

const ChatComponent = () => {
  const [message, setMessage] = useState<string>("");
  const [userData, setUserData] = useState<data.APIResponseUserData>(data.defaultAPIResponseUserData);
  const [userDataSet, setUserDataSet] = useState<boolean>(false)
  const [authToken, setAuthToken] = useState<string>("")
  const [messagesState, setMessages] = useState<data.Message[]>([]);
  const [status, setStatus] = useState<boolean>(false);

  /// :::::::::::::::::::: Refs ::::::::::::::::::::::
  const socketRef = useRef<WebSocket | null>(null);
  const scrollBottomRef = useRef<HTMLDivElement>(null)
  const userIdRef = useRef<string>("");
  
  /// Zustand
  const connectWsSignal = useTriggerStore((state) => state.connectWsSignal);
  const currentCustomerIdZus = UseAgentChatState((state) => state.currentCustomerId);
  const currentThreadIdZus = UseAgentChatState((state) => state.currentThreadId);
  const redirectToChat = UseAgentDashboardState((state) => state.updateState);
  const resolveChatSignal = useTriggerStore((state) => state.resolveChatSignal);

  useEffect(() => {
    if(currentThreadIdZus) {
      redirectToChat("chat-page")
    }
  },[currentCustomerIdZus, currentThreadIdZus, redirectToChat])

  useEffect(() => {
    if (connectWsSignal > 0) {
      connectAgentToCustomer();
    }
    return () => {
      if (socketRef.current) {
        socketRef.current.close();
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [connectWsSignal]);

  // Auto-scroll to bottom when messages change
  useEffect(() => {
    if (scrollBottomRef.current) {
      scrollBottomRef.current.scrollIntoView({ behavior: "smooth" })
    }
  }, [messagesState])

  useEffect(() => {
    if (resolveChatSignal > 0) {
      handleResolveChat();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resolveChatSignal]);
  
  function connectWebSocket() {
        if (socketRef.current) socketRef.current.close();
        const stored = JSON.parse(localStorage.getItem("user_data") ?? "{}");
        const token = stored.token ?? userData.token;
        if (!token || !currentThreadIdZus) return;

        socketRef.current = new WebSocket(`ws://localhost:8787/api/chat/${currentThreadIdZus}/ws?token=${token}`)
        
        socketRef.current.addEventListener('open', () => {
          setStatus(true);
        });

        socketRef.current.addEventListener('close', () => {
          setStatus(false);
        });

        socketRef.current.addEventListener('message', (msg) => {
          const parsed = JSON.parse(msg.data);
          
          if (parsed.type === 'history') {
            const historyArr = parsed.messages.map((item: any) => ({
                message: item.content,
                senderId: item.sender_id,
                sentAt: formatShortTime(new Date(item.timestamp))
            }))
            setMessages(historyArr)
          } 

          if (parsed.type === 'message') {
            if (parsed.sender_id === userIdRef.current) return;

            const incomingMsg: data.Message = {
              message: parsed.content,
              senderId: parsed.sender_id,
              sentAt: formatShortTime(new Date(parsed.timestamp))
            }
            setMessages((prevMessages) => [...prevMessages, incomingMsg]);
          }
      })
  };

  async function loadUserData(): Promise<boolean> {
    const raw = localStorage.getItem("user_data") ?? "";
    console.log('[ChatComponent] loadUserData raw:', raw);
    if (!raw) return false;
    const parsed = JSON.parse(raw);
    console.log('[ChatComponent] loadUserData parsed:', parsed);
    if (parsed) {
      setUserData(parsed);
      setUserDataSet(true)
      setAuthToken(parsed.token as string);
      userIdRef.current = parsed.userData.id;
      fetch(`${HTTP_API_URL}/api/joinlist`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${parsed.token}`,
        },
        body: JSON.stringify({ agentId: parsed.userData.id, role: "agent" }),
      }).catch(() => {});
      return true;
    } 
    return false;
  }

  async function loadChatHistory(threadId: string): Promise<boolean> {
    if (!threadId) return false;
    try {
      const raw = localStorage.getItem("user_data") ?? "";
      const parsed = JSON.parse(raw);
      const token = parsed?.token ?? authToken;
      const res = await fetch(`${HTTP_API_URL}/api/chatData/${threadId}`, {
        headers: {
          "Authorization": `Bearer ${token}`
        }
      });
      if (!res.ok) throw new Error("Failed to fetch history");
      const rawThreadHistory: data.API_CHAT_DATA = await res.json() ?? []
      if (!rawThreadHistory?.messages) return false;
      const threadHistory: data.Message[] = rawThreadHistory.messages.map(msg => ({
        message: msg.content,
        senderId: msg.sender_id,
        sentAt: formatShortTime(new Date(msg.timestamp))
      }));
      setMessages(threadHistory); 
    } catch (error) {
      console.error("Error loading history:", error);
      return false;
    }
    return true
  }

  async function sendMessage(msgContent: string) {
    if (socketRef.current && socketRef.current.readyState === WebSocket.OPEN && userData?.userData && currentCustomerIdZus) {
      const payload = JSON.stringify({
        content: msgContent,
        senderId: userIdRef.current,     
        receiverId: currentCustomerIdZus 
      })
      socketRef.current.send(payload);
    } else {
      console.error("WebSocket not ready");
    }
  }

  async function handleResolveChat() {
    if (socketRef.current && socketRef.current.readyState === WebSocket.OPEN && userData?.userData && currentCustomerIdZus) {
      const payload = JSON.stringify({
        type: "RESOLVE_CHAT",
        threadId: currentThreadIdZus,     
      })
      socketRef.current.send(payload);
    } else {
      console.error("WebSocket not ready");
    }
  }

  async function connectAgentToCustomer() {
    if (!currentThreadIdZus) return;
    connectWebSocket(); 
    await loadChatHistory(currentThreadIdZus); 
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (message.trim() === "") return
    const newMessage: data.Message = {
      message,
      senderId: userIdRef.current,
      sentAt: formatShortTime(new Date()),
    }
    await sendMessage(message); 
    setMessages((prev) => [...prev, newMessage])
    setMessage("")
  }

  useEffect(() => {
    if (!userDataSet) loadUserData();
  }, [userDataSet]) 

  const chatArea =  (
    <ScrollArea 
        className="grow"
        style={{ height: "50%", overflowY: "auto" }}
    >
        <ChatList className="space-y-5 p-4">
          <ChatBadge />
          {messagesState.map((msg: data.Message, index: number) => {
            const sender: data.User | undefined = data.participants.find((u: data.User) => u.id === msg.senderId)
            const isSent: boolean = msg.senderId === userIdRef.current;
            
            return (
              <ChatBubble key={index} variant={isSent ? "sent" : "received"}>
                <ChatBubbleAvatar>
                  <ChatBubbleAvatarImage src={sender?.img} alt={sender?.username} />
                </ChatBubbleAvatar>
                <ChatBubbleMessage className="border">
                  <p className="text-[14px]">{msg.message}</p>
                  <div className="w-full text-xs mt-2">{msg.sentAt}</div>
                </ChatBubbleMessage>
              </ChatBubble>
            )
          })}
          <div ref={scrollBottomRef} />
        </ChatList>
      </ScrollArea>
  );

  const inactiveChat = <EmptyOutline />;

  return (
    <div className="w-full h-[85vh] flex flex-col">
      {status ? chatArea : inactiveChat}
      <form onSubmit={handleSubmit} className="flex relative bottom-0 left-0 right-0 place-items-center gap-2 pt-2 bg-background">
        <InputFile />
        <Input
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          className="rounded-full"
          placeholder="Type a message..."
        />
        <Button type="submit" variant="default" size="icon" className="shrink-0 rounded-full" disabled={!status}>
          <Send />
        </Button>
      </form>
    </div>
  )
}

export default ChatComponent