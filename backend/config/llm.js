import { ChatGoogle } from "@langchain/google";
import dotenv from "dotenv";
dotenv.config();
export const llm = new ChatGoogle({
  apiKey: process.env.GOOGLE_API_KEY,
  model: "gemini-3.5-flash-lite",
});
export default llm;