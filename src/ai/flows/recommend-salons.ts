'use server';

/**
 * @fileOverview Salon recommendation AI agent.
 */

import { ai } from '@/ai/genkit';
import { z } from 'genkit';
import {
  RecommendSalonsInputSchema,
} from '@/ai/schemas/recommend-salons-schemas';

function generateFallbackRecommendations(userPreferences: string, pastBookings?: string, trendingChoices?: string): string {
  const p = (userPreferences || '').toLowerCase();

  if (p.includes('балеаж') || p.includes('боядисване') || p.includes('коса') || p.includes('подстригване') || p.includes('сешоар')) {
    return `### Персонализирани препоръки за коса и стил ✨
- **Препоръчана техника:** Балеажът и модерните техники за преливане на цветове придават естествен обем и сияние без рязка граница при израстване.
- **Грижа & Възстановяване:** Препоръчваме да комбинирате процедурата с дълбоко хидратираща или кератинова терапия за защита на косъма.
- **Поддръжка:** Използвайте безсулфатен шампоан и подхранваща маска веднъж седмично за дълготраен блясък.
- **Избор на салон:** Разгледайте проверените салони по-долу с опитни колористи и високи оценки от клиенти.`;
  }

  if (p.includes('маникюр') || p.includes('педикюр') || p.includes('гел лак') || p.includes('нокти')) {
    return `### Персонализирани препоръки за маникюр & педикюр 💅
- **Препоръчана услуга:** Дълготраен гел лак с укрепваща каучукова база за максимална здравина и елегантен завършек.
- **Актуални трендове:** Пастелните нюанси, финият микро-френски маникюр и минималистичните акценти са сред най-предпочитаните.
- **Грижа:** Ежедневното нанасяне на масло за кожички запазва маникюра свеж и хидратиран по-дълго.
- **Избор на салон:** Вижте препоръчаните салони по-долу с доказано качество и висок клас материали.`;
  }

  if (p.includes('масаж') || p.includes('спа') || p.includes('релакс') || p.includes('лице')) {
    return `### Персонализирани препоръки за масажи & СПА 💆
- **Препоръчана терапия:** Комбинация от релаксиращ цялостен масаж и хидратираща СПА грижа за лице за пълно отпускане и регенерация.
- **Ползи:** Намалява нивата на стрес, освобождава мускулното напрежение и подобрява еластичността на кожата.
- **Съвет:** Препоръчваме да пиете достатъчно вода след процедурата за подпомагане на детоксикацията.
- **Избор на салон:** Разгледайте най-високо оценените релакс и бюти центрове по-долу.`;
  }

  if (p.includes('мъжко') || p.includes('брада') || p.includes('бръснар') || p.includes('fade') || p.includes('бръснене')) {
    return `### Препоръки за мъжко подстригване и оформяне ✂️
- **Препоръчан стил:** Прецизен fade преход, съчетан с геометрично контуриране на брадата и терапия с гореща кърпа.
- **Поддръжка:** За запазване на перфектната форма препоръчваме посещение на всеки 2 до 3 седмици.
- **Избор на салон:** Избрахме за Вас водещи бръснарници и мъжки салони с отлични отзиви.`;
  }

  if (p.includes('мигли') || p.includes('вежди') || p.includes('ламиниране') || p.includes('миглопластика')) {
    return `### Препоръки за перфектен поглед & вежди 👁️
- **Препоръчана процедура:** Ламиниране на мигли и архитектура на вежди за подчертан, естествен поглед без нужда от ежедневен грим.
- **Трайност:** Резултатът се запазва между 6 и 8 седмици при правилна последваща грижа.
- **Съвет:** Избягвайте мокрене и пара през първите 24 часа след процедурата.
- **Избор на салон:** По-долу ще намерите сертифицирани бюти специалисти с висок рейтинг.`;
  }

  return `### Персонализирани препоръки от Glaura ✨
- **Анализ на търсенето:** Въз основа на Вашето запитване ("${userPreferences}"), подбрахме водещи професионалисти в платформата.
- **Препоръка:** Разгледайте отзивите, снимките от реални клиенти и пълния ценоразпис на препоръчаните салони по-долу.
- **Резервация:** Можете директно да изберете удобен ден и свободен час от календара на всеки салон.`;
}

export async function recommendSalons(input: any): Promise<{ recommendations: string; error?: string }> {
  try {
    const result = await recommendSalonsFlow(input);
    if (result && result.recommendations && result.recommendations.trim().length > 0) {
      return { recommendations: result.recommendations };
    }
  } catch (e: unknown) {
    console.warn("Genkit AI unavailable or failed, generating intelligent fallback recommendations:", e);
  }

  // Graceful intelligent fallback
  const fallback = generateFallbackRecommendations(
    input?.userPreferences || '',
    input?.pastBookings,
    input?.trendingChoices
  );
  return { recommendations: fallback };
}

const PromptOutputSchema = z.object({ recommendations: z.string().optional() });

const prompt = ai.definePrompt({
  name: 'recommendSalonsPrompt',
  input: {schema: RecommendSalonsInputSchema},
  output: {schema: PromptOutputSchema },
  prompt: `Ти си AI консултант по красота за Glaura. Въз основа на потребителските предпочитания, минали резервации и актуални тенденции, препоръчай стил, техники и полезни съвети на потребителя. Предоставете препоръките структурирано с булети на български език.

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
