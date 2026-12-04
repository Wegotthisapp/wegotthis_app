import { guard, clip } from "./_lib/guard.js";

export default async function handler(req, res) {
  if (!(await guard(req, res))) return;

  try {
    const { title, category, city } = req.body || {};

    const prompt = `
      Suggest a fair EUR price range for this task.
      Title: ${clip(title) || "Unknown"}
      Category: ${clip(category, 40) || "Unknown"}
      City: ${clip(city, 60) || "Unknown"}
      Respond ONLY with something like: "30–50 EUR".
    `;

    const apiRes = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "gpt-4o-mini",
        messages: [{ role: "user", content: prompt }],
        max_tokens: 20,
      }),
    });

    if (!apiRes.ok) throw new Error(`OpenAI responded ${apiRes.status}`);

    const data = await apiRes.json();
    const suggestion = data.choices?.[0]?.message?.content?.trim() || "";

    // The model answers in free text like "30–50 EUR"; extract the numbers
    // so the client can fill the min/max fields directly.
    const numbers = (suggestion.match(/\d+(?:[.,]\d+)?/g) || []).map((n) =>
      Number(n.replace(",", "."))
    );
    const price_min = numbers[0] ?? null;
    const price_max = numbers[1] ?? numbers[0] ?? null;

    res.status(200).json({ price: suggestion, price_min, price_max, currency: "EUR" });
  } catch (err) {
    console.error("AI price error", err);
    res.status(500).json({ error: "AI price suggestion failed" });
  }
}
