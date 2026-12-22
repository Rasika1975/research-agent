import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  Check,
  Compass,
  Copy,
  Globe2,
  LogOut,
  Menu,
  MessageSquareText,
  Plus,
  Search,
  Sparkles,
} from "lucide-react";
import AuthScreen from "./AuthScreen.jsx";
import { apiRequest } from "./api.js";

const suggestions = [
  {
    icon: Compass,
    title: "Explore a topic",
    prompt: "What are the most promising approaches to carbon capture?",
    tint: "bg-[#eaf0e8] text-[#58735d]",
  },
  {
    icon: Search,
    title: "Find the latest",
    prompt: "What are the latest breakthroughs in solid-state batteries?",
    tint: "bg-[#f3ece2] text-[#9b7045]",
  },
  {
    icon: BookOpen,
    title: "Understand something",
    prompt: "Explain retrieval-augmented generation in simple terms.",
    tint: "bg-[#edeaf3] text-[#78658f]",
  },
];

function responseToText(response) {
  if (typeof response === "string") return response;
  if (Array.isArray(response)) {
    return response
      .map((part) => (typeof part === "string" ? part : part?.text ?? ""))
      .filter(Boolean)
      .join("\n");
  }
  if (response && typeof response === "object") {
    return response.text ?? JSON.stringify(response, null, 2);
  }
  return String(response ?? "");
}

function App() {
  const [messages, setMessages] = useState([]);
  const [authToken, setAuthToken] = useState(null);
  const [user, setUser] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState("");
  const [conversations, setConversations] = useState([]);
  const [activeConversationId, setActiveConversationId] = useState(null);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [isLoadingConversation, setIsLoadingConversation] = useState(false);
  const [error, setError] = useState("");
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [copiedMessage, setCopiedMessage] = useState(null);
  const bottomRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    let cancelled = false;
    const savedToken = localStorage.getItem("fieldnote_token");
    if (!savedToken) {
      setAuthReady(true);
      return () => {
        cancelled = true;
      };
    }

    apiRequest("/auth/me", { token: savedToken })
      .then(({ user: currentUser }) => {
        if (cancelled) return;
        setAuthToken(savedToken);
        setUser(currentUser);
      })
      .catch((requestError) => {
        if (cancelled) return;
        localStorage.removeItem("fieldnote_token");
        setAuthError(
          requestError.status === 401
            ? requestError.message
            : "Couldn't verify your session. Please sign in again.",
        );
      })
      .finally(() => {
        if (!cancelled) setAuthReady(true);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!authToken) return undefined;
    let cancelled = false;
    apiRequest("/conversations", { token: authToken })
      .then(({ conversations: savedConversations }) => {
        if (!cancelled) setConversations(savedConversations);
      })
      .catch((requestError) => {
        if (!cancelled) setError(requestError.message);
      });
    return () => {
      cancelled = true;
    };
  }, [authToken]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, isLoading]);

  function handleAuthenticated(result) {
    localStorage.setItem("fieldnote_token", result.token);
    setAuthToken(result.token);
    setUser(result.user);
    setAuthError("");
  }

  async function signOut() {
    const token = authToken;
    localStorage.removeItem("fieldnote_token");
    setAuthToken(null);
    setUser(null);
    setMessages([]);
    setConversations([]);
    setActiveConversationId(null);
    try {
      await apiRequest("/auth/logout", { token, method: "POST" });
    } catch (requestError) {
      if (requestError.status !== 401) {
        console.error("Could not revoke session:", requestError);
      }
    }
  }

  async function openConversation(conversationId) {
    setError("");
    setIsLoadingConversation(true);
    setIsSidebarOpen(false);
    try {
      const result = await apiRequest(`/conversations/${conversationId}`, {
        token: authToken,
      });
      setActiveConversationId(result.conversation.id);
      setMessages(result.messages);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setIsLoadingConversation(false);
    }
  }

  async function sendMessage(value = input, isRetry = false) {
    const query = value.trim();
    if (!query || isLoading) return;

    setError("");
    setInput("");
    if (!isRetry) {
      setMessages((current) => [...current, { role: "user", content: query }]);
    }
    setIsLoading(true);

    try {
      const data = await apiRequest("/chat", {
        token: authToken,
        method: "POST",
        body: { query, conversationId: activeConversationId || undefined },
      });
      if (data.response == null) {
        throw new Error("The assistant returned an empty response.");
      }

      setActiveConversationId(data.conversation.id);
      setConversations((current) => [
        data.conversation,
        ...current.filter((item) => item.id !== data.conversation.id),
      ]);
      setMessages((current) => [
        ...current,
        { role: "assistant", content: responseToText(data.response) },
      ]);
    } catch (requestError) {
      if (requestError.status === 401) {
        localStorage.removeItem("fieldnote_token");
        setAuthToken(null);
        setUser(null);
      }
      setError(
        requestError.message ||
          "Couldn't reach the assistant. Check that the backend is running and try again.",
      );
    } finally {
      setIsLoading(false);
      inputRef.current?.focus();
    }
  }

  function startNewChat() {
    setMessages([]);
    setActiveConversationId(null);
    setError("");
    setInput("");
    setIsSidebarOpen(false);
    inputRef.current?.focus();
  }

  async function copyMessage(content, index) {
    try {
      await navigator.clipboard.writeText(content);
      setCopiedMessage(index);
      window.setTimeout(() => setCopiedMessage(null), 1600);
    } catch {
      setError("Could not copy this response. Check your browser clipboard permissions.");
    }
  }

  if (!authReady) {
    return (
      <div className="flex min-h-[100dvh] items-center justify-center bg-paper text-[13px] text-[#858b82]">
        Loading your workspace...
      </div>
    );
  }

  if (!authToken) {
    return (
      <AuthScreen
        initialError={authError}
        onAuthenticated={handleAuthenticated}
      />
    );
  }

  const activeConversation = conversations.find(
    (conversation) => conversation.id === activeConversationId,
  );

  return (
    <div className="flex h-[100dvh] min-h-[560px] overflow-hidden bg-paper text-ink">
      <AnimatePresence>
        {isSidebarOpen && (
          <>
            <motion.button
              aria-label="Close navigation"
              className="fixed inset-0 z-30 bg-black/20 md:hidden"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsSidebarOpen(false)}
            />
            <motion.aside
              className="fixed inset-y-0 left-0 z-40 w-[280px] md:hidden"
              initial={{ x: -300 }}
              animate={{ x: 0 }}
              exit={{ x: -300 }}
              transition={{ type: "spring", stiffness: 280, damping: 30 }}
            >
              <Sidebar
                activeConversationId={activeConversationId}
                conversations={conversations}
                email={user?.email}
                onNewChat={startNewChat}
                onOpenConversation={openConversation}
                onSignOut={signOut}
              />
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      <aside className="hidden w-[260px] shrink-0 border-r border-[#e9ebe6] bg-[#fbfcfa] md:flex">
        <Sidebar
          activeConversationId={activeConversationId}
          conversations={conversations}
          email={user?.email}
          onNewChat={startNewChat}
          onOpenConversation={openConversation}
          onSignOut={signOut}
        />
      </aside>

      <main className="relative flex min-w-0 flex-1 flex-col">
        <header className="flex h-[72px] shrink-0 items-center justify-between border-b border-[#e9ebe6]/80 px-5 sm:px-8">
          <div className="flex items-center gap-3">
            <button
              aria-label="Open navigation"
              className="icon-button -ml-2 md:hidden"
              onClick={() => setIsSidebarOpen(true)}
            >
              <Menu size={19} />
            </button>
            <div className="flex items-center gap-2 text-[13px] text-[#8b9088]">
              <span className="hidden sm:inline">Workspace</span>
              <span className="hidden text-[#c5c9c2] sm:inline">/</span>
              <span className="max-w-[200px] truncate font-medium text-[#555b53]">
                {activeConversation?.title || "New research"}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <div className="hidden items-center gap-2 rounded-full border border-[#e8ebe5] bg-white px-3 py-1.5 text-[11px] font-medium text-[#687267] sm:flex">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#8eaa8e] opacity-40" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-[#739174]" />
              </span>
              AI ready
            </div>
            <span className="hidden max-w-[150px] truncate text-[12px] text-[#73796f] sm:inline">
              {user?.email}
            </span>
            <button
              aria-label="Sign out"
              className="icon-button"
              onClick={signOut}
              title="Sign out"
            >
              <LogOut size={17} />
            </button>
          </div>
        </header>

        <section
          className={`conversation-scroll flex-1 overflow-y-auto px-4 sm:px-8 ${
            messages.length === 0 ? "flex flex-col" : ""
          }`}
        >
          {isLoadingConversation ? (
            <div className="mx-auto flex h-full max-w-[760px] items-center justify-center text-[13px] text-[#858b82]">
              Loading conversation...
            </div>
          ) : messages.length === 0 ? (
            <div className="mx-auto flex w-full max-w-[760px] flex-1 flex-col justify-center pb-8 pt-10">
              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.45 }}
              >
                <div className="mb-7 flex h-12 w-12 items-center justify-center rounded-[17px] border border-[#e6e9e2] bg-white text-[#638069] shadow-sm">
                  <Sparkles size={21} strokeWidth={1.8} />
                </div>
                <p className="mb-3 text-[12px] font-semibold uppercase tracking-[0.16em] text-[#819080]">
                  Your research companion
                </p>
                <h1 className="max-w-[620px] font-serif text-[39px] font-medium leading-[1.13] tracking-[-0.045em] text-[#282d27] sm:text-[52px]">
                  Good questions lead
                  <br className="hidden sm:block" />{" "}
                  <span className="text-[#829182]">somewhere interesting.</span>
                </h1>
                <p className="mt-5 max-w-[480px] text-[15px] leading-7 text-[#858a82]">
                  Explore ideas, dig into the details, and make sense of what
                  you find. What are you curious about?
                </p>
              </motion.div>

              <div className="mt-10 grid gap-3 sm:grid-cols-3">
                {suggestions.map((item, index) => {
                  const Icon = item.icon;
                  return (
                    <motion.button
                      key={item.title}
                      className="group rounded-2xl border border-[#e9ebe6] bg-white p-4 text-left shadow-[0_3px_14px_-12px_rgba(30,40,30,0.2)] transition hover:-translate-y-0.5 hover:border-[#d5ddd3] hover:shadow-soft"
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: 0.12 + index * 0.08 }}
                      onClick={() => sendMessage(item.prompt)}
                    >
                      <span
                        className={`mb-4 flex h-9 w-9 items-center justify-center rounded-xl ${item.tint}`}
                      >
                        <Icon size={17} strokeWidth={1.8} />
                      </span>
                      <span className="block text-[13px] font-semibold text-[#41473f]">
                        {item.title}
                      </span>
                      <span className="mt-1.5 block text-[12px] leading-[1.55] text-[#92968f]">
                        {item.prompt}
                      </span>
                    </motion.button>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="mx-auto w-full max-w-[760px] pb-10 pt-9">
              <AnimatePresence initial={false}>
                {messages.map((message, index) => (
                  <motion.article
                    key={`${index}-${message.role}`}
                    className={`mb-8 flex gap-3.5 ${
                      message.role === "user" ? "justify-end" : "justify-start"
                    }`}
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.25 }}
                  >
                    {message.role === "assistant" && (
                      <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[#e7eae3] bg-white text-[#718574]">
                        <Sparkles size={15} />
                      </div>
                    )}
                    <div
                      className={`max-w-[88%] sm:max-w-[82%] ${
                        message.role === "user" ? "order-first" : ""
                      }`}
                    >
                      {message.role === "user" ? (
                        <div className="rounded-2xl rounded-tr-md bg-[#e9eee7] px-4 py-3 text-[14px] leading-6 text-[#3d473d]">
                          {message.content}
                        </div>
                      ) : (
                        <>
                          <div className="whitespace-pre-wrap break-words pt-1 text-[14px] leading-[1.85] text-[#454b43]">
                            {message.content}
                          </div>
                          <button
                            className="mt-3 inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[11px] text-[#92978f] transition hover:bg-white hover:text-[#5d665c]"
                            onClick={() => copyMessage(message.content, index)}
                          >
                            {copiedMessage === index ? (
                              <Check size={13} />
                            ) : (
                              <Copy size={13} />
                            )}
                            {copiedMessage === index ? "Copied" : "Copy"}
                          </button>
                        </>
                      )}
                    </div>
                    {message.role === "user" && (
                      <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#dfe5dc] text-[11px] font-semibold text-[#677365]">
                        Y
                      </div>
                    )}
                  </motion.article>
                ))}
              </AnimatePresence>
              {isLoading && <ThinkingIndicator />}
              {error && (
                <motion.div
                  className="mb-6 ml-11 rounded-xl border border-[#efded7] bg-[#fff9f6] px-4 py-3 text-[13px] leading-5 text-[#9a5d4c]"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                >
                  {error}
                  <button
                    className="ml-2 font-semibold underline underline-offset-2"
                    onClick={() =>
                      sendMessage(messages[messages.length - 1]?.content, true)
                    }
                  >
                    Try again
                  </button>
                </motion.div>
              )}
              <div ref={bottomRef} />
            </div>
          )}
        </section>

        <div className="shrink-0 px-4 pb-5 pt-3 sm:px-8 sm:pb-7">
          <div className="mx-auto max-w-[760px]">
            <form
              className="rounded-[20px] border border-[#e3e7e0] bg-white p-2 shadow-[0_12px_36px_-26px_rgba(33,43,33,0.3)] transition focus-within:border-[#cbd6c9] focus-within:shadow-[0_14px_42px_-25px_rgba(50,72,50,0.28)]"
              onSubmit={(event) => {
                event.preventDefault();
                sendMessage();
              }}
            >
              <textarea
                ref={inputRef}
                aria-label="Ask your research assistant"
                className="max-h-36 min-h-[48px] w-full resize-none bg-transparent px-3 pt-2.5 text-[14px] leading-6 text-[#343a33] outline-none placeholder:text-[#a3a89f]"
                placeholder="Ask anything you want to explore..."
                rows={1}
                value={input}
                onChange={(event) => setInput(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !event.shiftKey) {
                    event.preventDefault();
                    sendMessage();
                  }
                }}
              />
              <div className="flex items-center justify-between px-1 pb-0.5">
                <div className="flex items-center gap-2 pl-2 text-[11px] text-[#9a9f97]">
                  <Globe2 size={14} strokeWidth={1.7} />
                  <span>Web-enabled research</span>
                </div>
                <button
                  aria-label="Send message"
                  className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#536b56] text-white transition hover:bg-[#435a46] disabled:cursor-not-allowed disabled:bg-[#dfe4dd] disabled:text-[#a0a89f]"
                  disabled={!input.trim() || isLoading}
                  type="submit"
                >
                  <ArrowUp size={17} strokeWidth={2} />
                </button>
              </div>
            </form>
            <p className="mt-3 text-center text-[10px] tracking-wide text-[#a2a69f]">
              AI can make mistakes. Check important information.
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}

function Sidebar({
  onNewChat,
  onOpenConversation,
  conversations,
  activeConversationId,
  email,
  onSignOut,
}) {
  return (
    <div className="flex h-full w-full flex-col px-4 pb-5 pt-6">
      <a className="mb-8 flex items-center gap-2.5 px-2" href="/" aria-label="Fieldnote home">
        <span className="flex h-9 w-9 items-center justify-center rounded-[13px] bg-[#536b56] text-white shadow-sm">
          <MessageSquareText size={17} strokeWidth={1.8} />
        </span>
        <span className="font-serif text-[21px] font-semibold tracking-[-0.04em] text-[#30372f]">
          fieldnote
          <span className="text-[#91a18e]">.</span>
        </span>
      </a>

      <button
        className="flex h-10 items-center justify-center gap-2 rounded-xl bg-[#536b56] text-[13px] font-medium text-white shadow-sm transition hover:bg-[#435a46]"
        onClick={onNewChat}
      >
        <Plus size={16} />
        New conversation
      </button>

      <div className="mt-8">
        <p className="mb-3 px-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#a0a59d]">
          Your space
        </p>
        <div className="flex items-center gap-3 rounded-xl bg-[#f0f2ed] px-3 py-2.5 text-[12px] font-medium text-[#526050]">
          <Compass size={15} strokeWidth={1.8} />
          <span>Research assistant</span>
        </div>
      </div>

      <div className="mt-8">
        <div className="mb-3 flex items-center justify-between px-2">
          <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#a0a59d]">
            Recent
          </p>
          <button aria-label="View all conversations" className="icon-button h-7 w-7">
            <ArrowDown size={13} className="-rotate-90" />
          </button>
        </div>
        <div className="max-h-[34vh] space-y-1 overflow-y-auto">
          {conversations.length ? (
            conversations.map((conversation) => (
              <button
                key={conversation.id}
                className={`flex w-full items-center gap-2.5 rounded-lg px-2 py-2 text-left text-[12px] transition ${
                  activeConversationId === conversation.id
                    ? "bg-[#f0f2ed] text-[#526050]"
                    : "text-[#858b82] hover:bg-[#f4f5f2]"
                }`}
                onClick={() => onOpenConversation(conversation.id)}
                title={conversation.title}
              >
                <MessageSquareText className="shrink-0" size={14} strokeWidth={1.7} />
                <span className="truncate">{conversation.title}</span>
              </button>
            ))
          ) : (
            <div className="flex items-center gap-2.5 rounded-lg px-2 py-2 text-[12px] text-[#9da198]">
              <MessageSquareText size={14} strokeWidth={1.7} />
              <span>No conversations yet</span>
            </div>
          )}
        </div>
      </div>

      <div className="mt-auto rounded-2xl border border-[#e9ebe5] bg-white p-4">
        <div className="mb-2 flex h-8 w-8 items-center justify-center rounded-xl bg-[#f2f4ef] text-[#70836e]">
          <Sparkles size={15} />
        </div>
        <p className="text-[12px] font-semibold text-[#4c554a]">Curiosity, meet clarity.</p>
        <p className="mt-1.5 text-[11px] leading-[1.6] text-[#969b92]">
          Your AI research partner for exploring the questions that matter.
        </p>
      </div>
      <div className="mt-4 flex items-center justify-between px-2 text-[10px] text-[#a0a59d]">
        <span>FIELDNOTE · BETA</span>
        <span className="flex items-center gap-1.5">
          <span className="h-1.5 w-1.5 rounded-full bg-[#8da38b]" />
          Connected
        </span>
      </div>
      <button
        className="mt-3 flex items-center gap-2.5 rounded-xl border-t border-[#e9ebe6] px-2 pt-4 text-left"
        onClick={onSignOut}
      >
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#e8ede6] text-[11px] font-semibold uppercase text-[#617260]">
          {email?.charAt(0) || "U"}
        </span>
        <span className="min-w-0 flex-1 truncate text-[11px] text-[#757b72]">
          {email}
        </span>
        <LogOut className="shrink-0 text-[#9ba097]" size={15} />
      </button>
    </div>
  );
}

function ThinkingIndicator() {
  return (
    <motion.div
      className="mb-8 flex items-start gap-3.5"
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
    >
      <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[#e7eae3] bg-white text-[#718574]">
        <Sparkles size={15} />
      </div>
      <div className="flex items-center gap-1.5 pt-3">
        {[0, 1, 2].map((dot) => (
          <motion.span
            key={dot}
            className="h-1.5 w-1.5 rounded-full bg-[#879886]"
            animate={{ y: [0, -4, 0], opacity: [0.45, 1, 0.45] }}
            transition={{
              duration: 0.85,
              repeat: Infinity,
              delay: dot * 0.14,
              ease: "easeInOut",
            }}
          />
        ))}
        <span className="ml-1 text-[12px] text-[#92988f]">Thinking...</span>
      </div>
    </motion.div>
  );
}

export default App;
