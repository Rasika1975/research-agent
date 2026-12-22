import { MessagesAnnotation, StateGraph } from "@langchain/langgraph";
import { ToolNode } from "@langchain/langgraph/prebuilt";
import llm from "./config/llm.js";
import webSearchTool from "./tools/webSearchTool.js";
import fetchTool from "./tools/fetchTool.js";

// 1. Saare tools ki array
const tools = [webSearchTool, fetchTool];

// 2. LLM ke saath tools ko bind karna
const llmWithTools = llm.bindTools(tools);

// 3. ToolNode setup
const toolNode = new ToolNode(tools);

// 4. LLM Node function
const llmRes = async (state) => {
  const res = await llmWithTools.invoke(state.messages);
  return {
    messages: [res],
  };
};

// 5. Conditional edge function (tool call karna hai ya end)
const shouldContinue = async (state) => {
  const lastMessage = state.messages[state.messages.length - 1];

  if (lastMessage.tool_calls && lastMessage.tool_calls.length > 0) {
    return "toolNode";
  }

  return "__end__";
};

// 6. LangGraph workflow banana aur compile karna
const graph = new StateGraph(MessagesAnnotation)
  .addNode("llm", llmRes)
  .addNode("toolNode", toolNode)
  .addEdge("__start__", "llm")
  .addConditionalEdges("llm", shouldContinue)
  .addEdge("toolNode", "llm")
  .compile();

export default graph;