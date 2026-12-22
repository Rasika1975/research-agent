import { tool } from "@langchain/core/tools";
import ateve from "../config/ateve.js";
import z from "zod";

const webSearchTool = tool(
  async ({ query }) => {
    const response = await ateve.search({
      query,
      max_results: 10,
      safe_search: true
    })
    return response;
  },
  {
    name: "web_search",
    description: "Search the internet for latest information and research.",
    schema: z.object({
      query: z.string().describe("web search query"),
    }),
  }
)
export default webSearchTool;