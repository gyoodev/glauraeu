
'use client';

import React from 'react';

// This is a placeholder component.
// All functionality has been moved to `/business/manage`
// This file can be removed in the future if no specific single business dashboard is planned.
export default function BusinessDashboardRedirect() {
  return (
    <div className="container mx-auto py-10">
      <h1 className="text-3xl font-bold mb-6">Преглед на Бизнеса</h1>
      <p>Тази страница е в процес на разработка. Основното управление на вашите бизнеси е налично в <a href="/business/manage" className="text-primary hover:underline">общия бизнес панел</a>.</p>
    </div>
  );
}
