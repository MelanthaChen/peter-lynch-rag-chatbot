import { Link } from "react-router-dom";
import { MessageCircle } from "lucide-react";

export default function ChatBubble() {
  return (
    <Link to="/chat" aria-label="Ask Expert"
      className="fixed bottom-5 right-5 z-30 flex h-12 items-center gap-2 rounded-full bg-emerald-700 px-4 text-sm font-semibold text-white shadow-lg shadow-emerald-950/20 hover:bg-emerald-800 sm:px-5">
      <MessageCircle size={19} /> <span className="hidden sm:inline">Ask Expert</span>
    </Link>
  );
}
