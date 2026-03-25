
import React from 'react';

// Force dynamic rendering to prevent build errors during static generation when Firebase is used
export const dynamic = "force-dynamic";

const InventoryManagementPage: React.FC = () => {
  return (
    <div className="container mx-auto px-4 py-8">
      <h1 className="text-2xl font-bold mb-4">Управление на наличност</h1>
      <p>Тук ще бъде страницата за управление на наличност.</p>
    </div>
  );
};

export default InventoryManagementPage;
