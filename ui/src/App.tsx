import { Navigate, Route, Routes } from 'react-router';
import Shell from './components/Shell.tsx';
import AgentPage from './pages/AgentPage.tsx';

function Placeholder({ label }: { label: string }) {
  return <div className="p-8 text-muted-foreground">{label}</div>;
}

export default function App() {
  return (
    <Routes>
      <Route element={<Shell />}>
        <Route index element={<Navigate to="/agents" replace />} />
        <Route path="/agents" element={<Placeholder label="Pick an agent" />} />
        <Route path="/agents/:agentName/:sessionId?" element={<AgentPage />} />
        <Route path="/workflows/:workflowName/runs?/:runId?" element={<Placeholder label="Workflow (Task 11)" />} />
      </Route>
    </Routes>
  );
}
