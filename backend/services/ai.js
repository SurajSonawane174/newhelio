const { GoogleGenAI, Type } = require('@google/genai');

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

// 1. DMS Document Metadata Extractor (Runs in RAM before AES-256 encryption)
exports.extractVaultMetadata = async (fileBuffer, mimeType, originalName) => {
  const response = await ai.models.generateContent({
    model: 'gemini-3.5-flash-lite',
    contents: [
      {
        inlineData: {
          data: fileBuffer.toString('base64'),
          mimeType
        }
      },
      `Inspect this document (${originalName}) and return metadata for an encrypted personal vault.`
    ],
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          category: {
            type: Type.STRING,
            enum: ['Academics', 'Internships', 'Resumes', 'Identity', 'Certificates', 'Other']
          },
          summary: { type: Type.STRING },
          tags: { type: Type.ARRAY, items: { type: Type.STRING } }
        },
        required: ['title', 'category', 'summary', 'tags']
      }
    }
  });

  return JSON.parse(response.text);
};

// 2. Admin Portfolio & DMS Suggestions (Uses gemini-3.8-flash)
exports.generateSiteAndVaultSuggestions = async ({ projects, skills, vaultMetadata }) => {
  const prompt = `
    Analyze this developer portfolio (HelioCoder) and vault metadata.
    Projects: ${JSON.stringify(projects)}
    Skills: ${JSON.stringify(skills)}
    Vault Metadata (non-sensitive titles, categories, tags, summaries): ${JSON.stringify(vaultMetadata)}

    Return actionable suggestions to improve the portfolio website, highlight unlisted experience/certificates from the vault, and keep the document vault well-organized.
  `;

  const response = await ai.models.generateContent({
    model: 'gemini-3.8-flash',
    contents: prompt,
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          websiteImprovements: { type: Type.ARRAY, items: { type: Type.STRING } },
          vaultHighlightsToFeature: { type: Type.ARRAY, items: { type: Type.STRING } },
          vaultOrganizationTips: { type: Type.ARRAY, items: { type: Type.STRING } }
        },
        required: ['websiteImprovements', 'vaultHighlightsToFeature', 'vaultOrganizationTips']
      }
    }
  });

  return JSON.parse(response.text);
};

// 3. Public Portfolio Assistant (Strictly public data only, uses gemini-3.1-flash-lite)
exports.chatWithPortfolioAI = async (question, publicPortfolioData) => {
  const response = await ai.models.generateContent({
    model: 'gemini-3.1-flash-lite',
    contents: [
      `You are the AI assistant for Suraj Sonawane's HelioCoder portfolio. Answer only from this public data: ${JSON.stringify(publicPortfolioData)}. Do not mention or access private vault files.`,
      question
    ]
  });

  return response.text;
};
