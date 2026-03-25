
'use server';

/**
 * @fileOverview AI agent that generates a compelling salon description.
 */

import {ai} from '@/ai/genkit';
import {z} from 'genkit';
import {
  GenerateSalonDescriptionInputSchema,
} from '@/ai/schemas/generate-salon-description-schemas';

export async function generateSalonDescription(
  input: any
): Promise<{ salonDescription?: string; error?: string }> {
  try {
    const result = await generateSalonDescriptionFlow(input);
    return { salonDescription: result.salonDescription };
  } catch (e: unknown) {
    console.error("Error in generateSalonDescription flow execution.");
    return { error: "An unexpected error occurred." }; 
  }
}

const PromptOutputSchema = z.object({ salonDescription: z.string().optional() });

const prompt = ai.definePrompt({
  name: 'generateSalonDescriptionPrompt',
  input: {schema: GenerateSalonDescriptionInputSchema},
  output: {schema: PromptOutputSchema}, 
  prompt: `Ти си експерт маркетинг копирайтър за козметични салони. Твоята задача е да създадеш завладяващо и привлекателно описание за салон въз основа на предоставената информация.

Име на салона: {{salonName}}
Услуги: {{serviceDescription}}
Атмосфера: {{atmosphereDescription}}
Целеви клиент: {{targetCustomerDescription}}
Уникални предимства: {{uniqueSellingPoints}}

Напиши описание на салона, което ще привлече клиенти и ще подчертае уникалните качества на салона. Описанието трябва да е кратко, ангажиращо и не повече от 150 думи. Моля, генерирайте описанието на български език.
`,
});

const generateSalonDescriptionFlow = ai.defineFlow(
  {
    name: 'generateSalonDescriptionFlow',
    inputSchema: GenerateSalonDescriptionInputSchema,
    outputSchema: z.object({ salonDescription: z.string() }), 
  },
  async (input): Promise<{ salonDescription: string }> => {
    const {output} = await prompt(input);
    if (!output || typeof output.salonDescription !== 'string' || output.salonDescription.trim() === '') {
        throw new Error("AI не върна валидно описание на салона.");
    }
    return { salonDescription: output.salonDescription };
  }
);
