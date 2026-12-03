const { GoogleGenAI, Type } = require('@google/genai');

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

const FALLBACK_MODELS = [
  'gemini-3.5-flash-lite',
  'gemini-3.1-flash-lite',
  'gemini-3.8-flash'
];

async function generateWithFallback(params, models = FALLBACK_MODELS) {
  let lastError;
  for (const model of models) {
    try {
      return await ai.models.generateContent({ ...params, model });
    } catch (err) {
      lastError = err;
      const msg = String(err?.message || '');
      const isTransient =
        msg.includes('503') ||
        msg.includes('UNAVAILABLE') ||
        msg.includes('429') ||
        msg.includes('high demand');
      if (!isTransient) throw err;
      await new Promise((r) => setTimeout(r, 700));
    }
  }
  throw lastError;
}

// 1. Auto-extract title, folder (from user's folders), summary & tags
exports.extractVaultMetadata = async (fileBuffer, mimeType, originalName, availableFolders = []) => {
  const folderList = availableFolders.length ? availableFolders.join(', ') : 'General';

  const response = await generateWithFallback({
    contents: [
      { inlineData: { data: fileBuffer.toString('base64'), mimeType } },
      `Inspect this document (${originalName}). Pick the single best matching folder from [${folderList}], generate a clean title, a 2-sentence summary, and 3-6 search tags.`
    ],
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          folder: { type: Type.STRING },
          summary: { type: Type.STRING },
          tags: { type: Type.ARRAY, items: { type: Type.STRING } }
        },
        required: ['title', 'folder', 'summary', 'tags']
      }
    }
  });

  return JSON.parse(response.text);
};

// 2. Natural-Language AI Vault Search
exports.searchVaultDocuments = async (query, vaultDocs) => {
  const catalog = vaultDocs.map((d) => ({
    id: String(d._id),
    title: d.title,
    folder: d.folder,
    summary: d.summary,
    tags: d.tags,
    originalName: d.originalName,
    uploadedAt: d.createdAt
  }));

  const response = await generateWithFallback({
    contents: `
      User search description: "${query}"
      Encrypted Vault Catalog: ${JSON.stringify(catalog)}

      Find the documents that best match what the user is describing.
      Return matching document IDs ordered by relevance along with a brief reason why each matches. Return an empty matches array if nothing is relevant.
    `,
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          matches: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                id: { type: Type.STRING },
                reason: { type: Type.STRING }
              },
              required: ['id', 'reason']
            }
          }
        },
        required: ['matches']
      }
    }
  });

  return JSON.parse(response.text);
};

// 3. Public Portfolio Chat (Strictly isolated from Vault)
exports.askPublicPortfolioAI = async (question, publicContext) => {
  const response = await generateWithFallback(
    {
      contents: [
        `You are HelioCoder's portfolio assistant. Answer visitor questions strictly using this public data: ${JSON.stringify(publicContext)}. Never mention private vault files.`,
        question
      ]
    },
    ['gemini-3.1-flash-lite', 'gemini-3.5-flash-lite']
  );

  return response.text;
};