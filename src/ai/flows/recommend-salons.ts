
'use server';

/**
 * @fileOverview Salon recommendation AI agent.
 */

import {ai} from '@/ai/genkit';
import {z} from 'genkit';
import {
  RecommendSalonsInputSchema,
} from '@/ai/schemas/recommend-salons-schemas';

export async function recommendSalons(input: any): Promise<{ recommendations?: string; error?: string }> {
  try {
    const result = await recommendSalonsFlow(input);
    return { recommendations: result.recommendations };
  } catch (e: unknown) {
    console.error("Error in recommendSalons flow execution.");
    return { error: "Failed to generate recommendations." };
  }
}

const PromptOutputSchema = z.object({ recommendations: z.string().optional() });

const prompt = ai.definePrompt({
  name: 'recommendSalonsPrompt',
  input: {schema: RecommendSalonsInputSchema},
  output: {schema: PromptOutputSchema },
  prompt: `Ти си AI консултант по красота. Въз основа на потребителските предпочитания, минали резервации и актуални тенденции, препоръчай салони и услуги на потребителя. Моля, предоставете препоръките на български език.

Потребителски предпочитания: {{{userPreferences}}}
{{#if pastBookings}}Минали резервации: {{{pastBookings}}}{{/if}}
{{#if trendingChoices}}Актуални тенденции: {{{trendingChoices}}}{{/if}}

Препоръки:`,
});

const recommendSalonsFlow = ai.defineFlow(
  {
    name: 'recommendSalonsFlow',
    inputSchema: RecommendSalonsInputSchema,
    outputSchema: z.object({ recommendations: z.string().optional() }),
  },
  async (input): Promise<{ recommendations?: string }> => {
    const {output} = await prompt(input);
    return { recommendations: output?.recommendations };
  }
);
