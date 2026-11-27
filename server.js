const express = require("express");
const cors = require("cors");
require("dotenv").config();
const { GoogleGenAI } = require("@google/genai");

const app = express();
const PORT = process.env.PORT || 3000;

const ai = new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY
});

app.use(cors());
app.use(express.json({ limit: "15mb" }));
app.use(express.static(__dirname));

// Kiá»ƒm tra mÃ¡y chá»§
app.get("/api/health", (req, res) => {
    res.json({
        status: "success",
        message: "MÃ¡y chá»§ Ä‘ang hoáº¡t Ä‘á»™ng!"
    });
});

// Giáº£i bÃ i báº±ng chá»¯ hoáº·c hÃ¬nh áº£nh
app.post("/api/solve", async (req, res) => {
    try {
        const question = (req.body.question || "").trim();
        const image = req.body.image;

        if (!question && !image) {
            return res.status(400).json({
                status: "error",
                message: "Báº¡n hÃ£y nháº­p Ä‘á» bÃ i hoáº·c chá»n áº£nh!"
            });
        }

        const parts = [];

        parts.push({
            text: `
Báº¡n lÃ  GIAI-BAI-AI, trá»£ lÃ½ há»c táº­p cho há»c sinh lá»›p 1 Ä‘áº¿n lá»›p 12.

HÃ£y Ä‘á»c ká»¹ Ä‘á» bÃ i vÃ  giáº£i chÃ­nh xÃ¡c báº±ng tiáº¿ng Viá»‡t.

QUY Táº®C:
- Náº¿u cÃ³ áº£nh, hÃ£y tá»± Ä‘á»c ná»™i dung trong áº£nh.
- Náº¿u áº£nh cÃ³ nhiá»u cÃ¢u, hÃ£y há»i ngÆ°á»i dÃ¹ng muá»‘n giáº£i cÃ¢u nÃ o náº¿u chÆ°a rÃµ.
- Giáº£i tá»«ng bÆ°á»›c ngáº¯n gá»n, dá»… hiá»ƒu.
- LuÃ´n ghi Ä‘Ã¡p Ã¡n cuá»‘i cÃ¹ng.
- KhÃ´ng sá»­ dá»¥ng LaTeX.
- KhÃ´ng sá»­ dá»¥ng cÃ¡c kÃ½ hiá»‡u nhÆ° $, \\begin{array}, \\hline, \\phantom.
- Vá»›i phÃ©p cá»™ng, trá»«, nhÃ¢n, hÃ£y Ä‘áº·t tÃ­nh tháº³ng cá»™t.
- Äáº·t phÃ©p tÃ­nh trong khá»‘i text.
- KhÃ´ng Ä‘á»ƒ chá»¯ hoáº·c kÃ½ hiá»‡u chen ngang phÃ©p tÃ­nh.
- KhÃ´ng tá»± bá»‹a dá»¯ liá»‡u náº¿u áº£nh khÃ´ng Ä‘á»c rÃµ; hÃ£y nÃ³i pháº§n nÃ o chÆ°a rÃµ.

VÃ­ dá»¥ Ä‘áº·t tÃ­nh:

\`\`\`text
  15847
+   455
-------
  16302
\`\`\`

BÃ i táº­p ngÆ°á»i dÃ¹ng nháº­p:
${question || "HÃ£y Ä‘á»c Ä‘á» bÃ i trong áº£nh vÃ  giáº£i giÃºp em."}
`
        });

        if (image) {
            const match = image.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);

            if (!match) {
                return res.status(400).json({
                    status: "error",
                    message: "áº¢nh khÃ´ng Ä‘Ãºng Ä‘á»‹nh dáº¡ng. HÃ£y chá»n áº£nh JPG hoáº·c PNG."
                });
            }

            parts.push({
                inlineData: {
                    mimeType: match[1],
                    data: match[2]
                }
            });
        }

        const response = await ai.models.generateContent({
            model: "gemini-3.5-flash-lite",
            contents: [
                {
                    role: "user",
                    parts: parts
                }
            ]
        });

        res.json({
            status: "success",
            message: response.text || "AI chÆ°a táº¡o Ä‘Æ°á»£c cÃ¢u tráº£ lá»i.",
            question: question
        });

    } catch (error) {
        console.error("Lá»—i Gemini:", error);

        res.status(500).json({
            status: "error",
            message: "AI Ä‘ang gáº·p lá»—i. HÃ£y thá»­ láº¡i sau nhÃ©!"
        });
    }
});

app.listen(PORT, () => {
    console.log(
        `GIAI-BAI-AI Ä‘ang cháº¡y táº¡i http://localhost:${PORT}`
    );
});

