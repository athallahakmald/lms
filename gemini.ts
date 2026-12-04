import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { and, eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { courseMaterials, courses, supportKnowledgeBase } from '../db/schema.ts';
import type { RoleCode } from '../db/users.ts';

function getAiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in Settings > Secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function scoreDocumentRelevance(query: string, docText: string): number {
  const tokens = query
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length > 2);
  if (tokens.length === 0) return 0;
  const lower = docText.toLowerCase();
  let score = 0;
  for (const token of tokens) {
    if (lower.includes(token)) {
      score += 1;
    }
  }
  return score;
}

export async function askLearningAssistant(params: {
  organizationId: number;
  userRole: RoleCode;
  question: string;
  mode: 'qa' | 'summarize' | 'study_guide' | 'recommend';
  courseId?: number | null;
}) {
  const ai = getAiClient();

  const orgCourses = await db
    .select()
    .from(courses)
    .where(eq(courses.organizationId, params.organizationId));

  const allMaterials = await db
    .select()
    .from(courseMaterials)
    .where(
      params.courseId
        ? and(
            eq(courseMaterials.organizationId, params.organizationId),
            eq(courseMaterials.courseId, params.courseId)
          )
        : eq(courseMaterials.organizationId, params.organizationId)
    );

  // Enforce RBAC permissions on document retrieval
  const authorizedMaterials = allMaterials.filter(
    (m) => m.allowedRoles.includes(params.userRole) || params.userRole === 'SUPER_ADMIN'
  );

  const courseMap = new Map(orgCourses.map((c) => [c.id, c]));

  const ranked = authorizedMaterials
    .map((m) => {
      const course = courseMap.get(m.courseId);
      const searchable = `${course?.title ?? ''} ${course?.category ?? ''} ${m.title} ${m.summary} ${m.contentText}`;
      return {
        material: m,
        course,
        score: scoreDocumentRelevance(params.question, searchable),
      };
    })
    .sort((a, b) => b.score - a.score);

  const selectedDocs =
    params.courseId || params.mode === 'summarize' || params.mode === 'study_guide'
      ? ranked.slice(0, 6)
      : ranked.filter((r) => r.score > 0).slice(0, 6);

  const docsForContext = selectedDocs.length > 0 ? selectedDocs : ranked.slice(0, 4);

  const contextBlock = docsForContext
    .map(
      (item, i) =>
        `[Doc ${i + 1}] Course: "${item.course?.title ?? 'General'}" (${item.course?.category ?? 'Enterprise'})\nDocument Title: "${item.material.title}" (${item.material.materialType})\nSummary: ${item.material.summary}\nContent:\n${item.material.contentText}`
    )
    .join('\n\n---\n\n');

  const courseCatalog = orgCourses
    .filter((c) => c.status === 'Published')
    .map((c) => `- ${c.title} (${c.category}, ${c.durationMinutes} min): ${c.description}`)
    .join('\n');

  const systemInstruction = `You are the Meridian Enterprise AI Learning Assistant.
Rules you MUST follow strictly:
1. Ground every answer in the Authorized Company Learning Documents provided below.
2. When citing facts or policies, explicitly reference the Document Title and Course Name in square brackets, e.g. [Doc: "..."].
3. If the user's question asks about policies, procedures, or facts NOT supported by the provided Authorized Company Learning Documents, DO NOT invent or guess company policies. State clearly: "This information is not available in your authorized company learning documents." and mention which closest course or contact (L&D Admin / Support) can help.
4. Keep explanations clear, structured, and professional.
5. Mode instructions:
   - qa: Answer directly with citations.
   - summarize: Provide a concise executive summary of the retrieved course documents.
   - study_guide: Produce a structured study guide (Key Concepts, Passing Thresholds, Practice Review Questions) strictly from the documents.
   - recommend: Recommend the most relevant courses from the Approved Course Catalog below based on the user's goal.`;

  const prompt = `Mode: ${params.mode}
User Role: ${params.userRole}
User Request: ${params.question}

Authorized Company Learning Documents:
${contextBlock || 'No matching authorized documents found.'}

Approved Course Catalog:
${courseCatalog}`;

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: prompt,
    config: {
      systemInstruction,
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
    },
  });

  const citations = docsForContext.map((d) => ({
    materialId: d.material.id,
    title: d.material.title,
    courseTitle: d.course?.title ?? 'Enterprise Course',
    materialType: d.material.materialType,
  }));

  return {
    answer: (response.text ?? '').trim(),
    citations,
    retrievedCount: docsForContext.length,
  };
}

export async function generateAssessmentDraft(params: {
  organizationId: number;
  courseId: number;
  questionCount: number;
  includeTypes: string[];
  focusTopic?: string;
}) {
  const ai = getAiClient();

  const [course] = await db
    .select()
    .from(courses)
    .where(
      and(eq(courses.id, params.courseId), eq(courses.organizationId, params.organizationId))
    )
    .limit(1);

  if (!course) {
    throw new Error('Course not found for organization.');
  }

  const materials = await db
    .select()
    .from(courseMaterials)
    .where(
      and(
        eq(courseMaterials.courseId, params.courseId),
        eq(courseMaterials.organizationId, params.organizationId)
      )
    );

  const sourceText = materials
    .map((m) => `Title: ${m.title}\nSummary: ${m.summary}\nContent: ${m.contentText}`)
    .join('\n\n');

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: `Create a corporate LMS draft assessment for the course "${course.title}" (${course.category}).
Objectives: ${course.learningObjectives.join('; ')}
Focus Topic: ${params.focusTopic || 'All course objectives'}
Question Count: ${params.questionCount}
Allowed Types: ${params.includeTypes.join(', ')}

Source Course Materials:
${sourceText || course.description}`,
    config: {
      systemInstruction:
        'You are an instructional assessment designer for an enterprise LMS. Generate rigorous assessment questions grounded strictly in the provided course materials, including grading rubrics. These drafts require trainer approval before publishing.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          rubricSummary: { type: Type.STRING },
          questions: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                questionType: {
                  type: Type.STRING,
                  description: 'Must be one of: MCQ, Essay, Case',
                },
                prompt: { type: Type.STRING },
                options: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                  description: '4 options for MCQ; empty array for Essay or Case',
                },
                correctAnswer: { type: Type.STRING },
                rubric: { type: Type.STRING },
                points: { type: Type.INTEGER },
              },
              required: ['questionType', 'prompt', 'options', 'correctAnswer', 'rubric', 'points'],
            },
          },
        },
        required: ['title', 'rubricSummary', 'questions'],
      },
    },
  });

  return JSON.parse((response.text ?? '{}').trim()) as {
    title: string;
    rubricSummary: string;
    questions: Array<{
      questionType: 'MCQ' | 'Essay' | 'Case';
      prompt: string;
      options: string[];
      correctAnswer: string;
      rubric: string;
      points: number;
    }>;
  };
}

export async function generateDraftSubmissionFeedback(params: {
  questionPrompt: string;
  rubric: string;
  learnerAnswer: string;
}) {
  const ai = getAiClient();

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: `Question: ${params.questionPrompt}
Grading Rubric: ${params.rubric}
Learner Answer: ${params.learnerAnswer}`,
    config: {
      systemInstruction:
        'Provide concise, constructive draft grading feedback (3-4 sentences) referencing the rubric criteria. Clearly note this is an AI draft for instructor review and never an automated employment decision.',
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
    },
  });

  return (response.text ?? '').trim();
}

export async function answerAnalyticsQuery(params: {
  question: string;
  analyticsSnapshot: Record<string, unknown>;
}) {
  const ai = getAiClient();

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: `Administrator Question: ${params.question}

Deterministic Database Metrics & Aggregations (JSON):
${JSON.stringify(params.analyticsSnapshot, null, 2)}`,
    config: {
      systemInstruction: `You are the Meridian Workforce Analytics AI Advisor.
Strict rules:
1. NEVER invent, extrapolate, or estimate any numerical metric. Cite ONLY exact numbers present in the provided JSON database snapshot.
2. If a metric shows "Insufficient Data" or null, explicitly state that data is insufficient rather than estimating.
3. Clearly separate "Measured Findings" (from database metrics) from "Advisory Recommendations" (strategic L&D suggestions).
4. Never claim a training program caused improved job performance without direct performance evidence, and never recommend automatic promotion, termination, or employee reassignment.`,
      thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM },
    },
  });

  return (response.text ?? '').trim();
}

export async function chatSupportAssistant(params: {
  organizationId: number;
  message: string;
  history: Array<{ role: string; text: string }>;
}) {
  const ai = getAiClient();

  const kbEntries = await db
    .select()
    .from(supportKnowledgeBase)
    .where(
      and(
        eq(supportKnowledgeBase.organizationId, params.organizationId),
        eq(supportKnowledgeBase.approvedForAi, true)
      )
    );

  const rankedKb = kbEntries
    .map((entry) => ({
      entry,
      score: scoreDocumentRelevance(
        params.message,
        `${entry.title} ${entry.category} ${entry.content} ${entry.troubleshootingSteps.join(' ')}`
      ),
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 5);

  const kbContext = rankedKb
    .map(
      (item, idx) =>
        `[KB ${idx + 1}] Title: "${item.entry.title}" | Category: ${item.entry.category}\nContent: ${item.entry.content}\nSteps:\n${item.entry.troubleshootingSteps.map((s, i) => `${i + 1}. ${s}`).join('\n')}`
    )
    .join('\n\n---\n\n');

  const conversationHistory = params.history
    .slice(-6)
    .map((h) => `${h.role}: ${h.text}`)
    .join('\n');

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: `Recent Conversation:\n${conversationHistory || 'None'}\n\nUser Message: ${params.message}\n\nApproved Support Knowledge Base:\n${kbContext}`,
    config: {
      systemInstruction: `You are the Meridian Corporate LMS Support Assistant.
Rules:
1. Answer professionally, step-by-step, citing exact Knowledge Base titles when relevant.
2. Never invent undocumented workarounds or internal system flags.
3. Ask clarifying questions if account/course details are missing.
4. Set shouldOfferEscalation = true if the issue requires human intervention (e.g. account provisioning, broken media/VPN, deadline extension, or unresolved error).
5. Classify the request into one of: "Account and Authentication", "Course Access", "Learning Materials", "Assessment Issues", "Technical Errors", "Other Support Requests".`,
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          reply: { type: Type.STRING },
          citedArticles: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          shouldOfferEscalation: { type: Type.BOOLEAN },
          suggestedCategory: { type: Type.STRING },
          suggestedPriority: {
            type: Type.STRING,
            description: 'One of: Low, Medium, High, Urgent',
          },
        },
        required: [
          'reply',
          'citedArticles',
          'shouldOfferEscalation',
          'suggestedCategory',
          'suggestedPriority',
        ],
      },
    },
  });

  return JSON.parse((response.text ?? '{}').trim()) as {
    reply: string;
    citedArticles: string[];
    shouldOfferEscalation: boolean;
    suggestedCategory: string;
    suggestedPriority: 'Low' | 'Medium' | 'High' | 'Urgent';
  };
}

export async function classifySupportTicket(params: {
  subject: string;
  description: string;
}) {
  const ai = getAiClient();

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: `Ticket Subject: ${params.subject}\nDescription: ${params.description}`,
    config: {
      systemInstruction:
        'Classify this internal LMS support ticket into one exact category ("Account and Authentication", "Course Access", "Learning Materials", "Assessment Issues", "Technical Errors", or "Other Support Requests") and suggest a priority ("Low", "Medium", "High", or "Urgent").',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          category: { type: Type.STRING },
          priority: { type: Type.STRING },
          rationale: { type: Type.STRING },
        },
        required: ['category', 'priority', 'rationale'],
      },
    },
  });

  return JSON.parse((response.text ?? '{}').trim()) as {
    category: string;
    priority: 'Low' | 'Medium' | 'High' | 'Urgent';
    rationale: string;
  };
}
