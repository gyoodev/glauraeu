
// This is a self-contained component with inline styles to avoid dependencies.
const FirebaseConfigErrorPage = () => {
  const pageStyle: React.CSSProperties = {
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
    backgroundColor: '#1a1a1a',
    color: '#e0e0e0',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: '100vh',
    padding: '2rem',
    textAlign: 'center',
    lineHeight: '1.6',
  };
  const cardStyle: React.CSSProperties = {
    backgroundColor: '#2c2c2c',
    padding: '2rem 2.5rem',
    borderRadius: '12px',
    maxWidth: '800px',
    border: '1px solid #444',
    boxShadow: '0 10px 25px rgba(0,0,0,0.2)',
  };
  const headerStyle: React.CSSProperties = {
    fontSize: '1.75rem',
    fontWeight: 'bold',
    color: '#ff5c5c',
    marginBottom: '1rem',
  };
   const codeBlockStyle: React.CSSProperties = {
    fontFamily: '"SF Mono", "Fira Code", "Fira Mono", "Roboto Mono", monospace',
    backgroundColor: '#1e1e1e',
    color: '#d4d4d4',
    padding: '1.5rem',
    borderRadius: '8px',
    textAlign: 'left',
    whiteSpace: 'pre-wrap',
    overflowWrap: 'break-word',
    border: '1px solid #555',
    marginTop: '1.5rem',
    marginBottom: '1.5rem',
    fontSize: '0.875rem'
  };

  return (
    <div style={pageStyle}>
      <div style={cardStyle}>
        <h1 style={headerStyle}>Грешка в Конфигурацията</h1>
        <p>Приложението не може да се свърже с Firebase.</p>
        <p style={{ marginTop: '1rem' }}>Необходимите ключове липсват в променливите на средата. Моля, конфигурирайте ги в контролния панел на Вашия хостинг доставчик (Netlify/Vercel) или в локалния .env.local файл.</p>
        <div style={codeBlockStyle}>
          {`# .env.local example
NEXT_PUBLIC_FIREBASE_API_KEY=YOUR_API_KEY
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=YOUR_AUTH_DOMAIN
NEXT_PUBLIC_FIREBASE_PROJECT_ID=YOUR_PROJECT_ID
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=YOUR_STORAGE_BUCKET
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=YOUR_SENDER_ID
NEXT_PUBLIC_FIREBASE_APP_ID=YOUR_APP_ID
`}
        </div>
        <p style={{ fontSize: '0.9rem', color: '#aaa' }}>Никога не споделяйте реалните си ключове публично или в хранилището на кода.</p>
      </div>
    </div>
  );
};

export default FirebaseConfigErrorPage;
