import { guard, clip } from "./_lib/guard.js";

export default async function handler(req, res) {
  if (!(await guard(req, res))) return;

  try {
    const { title, category, lang } = req.body || {};
    const language = lang === "it" ? "Italian" : "English";

    const prompt = `
      Suggest a short, friendly task description for:
      Title: ${clip(title)}
      Category: ${clip(category, 40)}
      Max 25 words. Write it in ${language}, in the first person, as the person asking for help.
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
        max_tokens: 80,
      }),
    });

    if (!apiRes.ok) throw new Error(`OpenAI responded ${apiRes.status}`);

    const data = await apiRes.json();
    const suggestion = data.choices?.[0]?.message?.content?.trim() || "";

    res.status(200).json({ description: suggestion });
  } catch (err) {
    console.error("AI error", err);
    res.status(500).json({ error: "AI generation failed" });
  }
}
