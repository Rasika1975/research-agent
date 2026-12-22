import { tool } from "@langchain/core/tools";
import ateve from "../config/ateve.js";
import z from "zod";
const fetchTool = tool(
  async ({ url }) => {
    const response = await ateve.fetch({
      url
    })
    console.log(response)
    return response
  },
  {
    name: "fetch_url",
    description: "Fetch and extract content from a specific URL to retrieve detailed information from web pages, articles, and documentation.",
    schema:z.object(
      {
        url:z.string().describe("fetch url")
      }
    )
  }
)
export default fetchTool;