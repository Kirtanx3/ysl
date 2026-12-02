import { GoogleGenAI } from "@google/genai";
import { NextRequest } from "next/server";
import { getAuthorizedUser } from "@/lib/auth";

const ALLOWED_MODELS = new Set([
  "gemma-4-31b-it",
  "kaggle-gpu",
]);

interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

export async function POST(req: NextRequest) {
  try {
    if (process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
      const user = await getAuthorizedUser();
      if (!user) {
        return Response.json(
          { error: "Unauthorized. Please sign in with an allowed team account." },
          { status: 401 }
        );
      }
    }

    const body = await req.json();
    const messages: ChatMessage[] = Array.isArray(body?.messages)
      ? body.messages
      : [];
    const requestedModel =
      typeof body?.model === "string" && ALLOWED_MODELS.has(body.model)
        ? body.model
        : "gemma-4-31b-it";

    if (messages.length === 0) {
      return Response.json(
        { error: "Please provide at least one message." },
        { status: 400 }
      );
    }

    if (requestedModel === "kaggle-gpu") {
      const rawUrl =
        (typeof body?.kaggleUrl === "string" ? body.kaggleUrl : "") ||
        process.env.KAGGLE_API_URL ||
        "";
      const kaggleUrl = rawUrl.trim().replace(/\/+$/, "");

      if (!/^https?:\/\/.+/.test(kaggleUrl)) {
        return Response.json(
          { error: "Kaggle GPU server is currently offline." },
          { status: 503 }
        );
      }

      try {
        const upstream = await fetch(`${kaggleUrl}/chat`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "ngrok-skip-browser-warning": "true",
          },
          body: JSON.stringify({ messages }),
          signal: AbortSignal.timeout(15000),
        });

        if (!upstream.ok || !upstream.body) {
          return Response.json(
            { error: "Kaggle GPU server is currently offline." },
            { status: 503 }
          );
        }

        return new Response(upstream.body, {
          headers: {
            "Content-Type": "text/plain; charset=utf-8",
            "Cache-Control": "no-cache",
          },
        });
      } catch {
        return Response.json(
          { error: "Kaggle GPU server is currently offline." },
          { status: 503 }
        );
      }
    }

    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) {
      return Response.json(
        {
          error:
            "GEMINI_API_KEY is not set. Add your free Google AI Studio key to .env.local and restart the server.",
        },
        { status: 500 }
      );
    }

    const ai = new GoogleGenAI({ apiKey });

    const contents = messages.map((m) => ({
      role: m.role === "assistant" ? "model" : "user",
      parts: [{ text: m.content }],
    }));

    const generateWithModel = (modelId: string) => {
      const isGemini = modelId.startsWith("gemini-");
      return ai.models.generateContentStream({
        model: modelId,
        contents,
        ...(isGemini
          ? {
              config: {
                systemInstruction:
                  "You are a helpful, concise AI assistant running on the cloud.",
              },
            }
          : {}),
      });
    };

    let responseStream;
    try {
      responseStream = await generateWithModel(requestedModel);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      if (
        requestedModel === "gemma-4-31b-it" &&
        (msg.includes("503") || msg.includes("UNAVAILABLE"))
      ) {
        try {
          responseStream = await generateWithModel("gemma-4-26b-a4b-it");
        } catch (err2: unknown) {
          const msg2 = err2 instanceof Error ? err2.message : String(err2);
          if (msg2.includes("503") || msg2.includes("UNAVAILABLE")) {
            responseStream = await generateWithModel("gemini-3.5-flash-lite");
          } else {
            throw err2;
          }
        }
      } else {
        throw err;
      }
    }

    const encoder = new TextEncoder();
    const stream = new ReadableStream({
      async start(controller) {
        try {
          for await (const chunk of responseStream) {
            const text = chunk.text;
            if (text) {
              controller.enqueue(encoder.encode(text));
            }
          }
          controller.close();
        } catch (err) {
          controller.error(err);
        }
      },
    });

    return new Response(stream, {
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-cache",
      },
    });
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : "Failed to generate response.";
    return Response.json({ error: message }, { status: 500 });
  }
}
