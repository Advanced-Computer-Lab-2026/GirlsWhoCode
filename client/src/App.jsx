import { BrowserRouter, Route, Routes } from 'react-router-dom';
import Login from './pages/Login';

function HomePage() {
  return <Login />;
}

function NotFoundPage() {
  return (
    <main className="min-h-screen bg-background px-8 py-12 text-foreground">
      <h1 className="text-3xl font-semibold tracking-tight">Page not found</h1>
    </main>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/login" element={<Login />} />
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </BrowserRouter>
  );
}