import { useState } from 'react';
import { ConceptCanvas } from './components/ConceptCanvas';
import { FocusGraph } from './components/FocusGraph';
import { Inspector } from './components/Inspector';
import { Sidebar } from './components/Sidebar';
import { TopBar } from './components/TopBar';

function App() {
  const [view, setView] = useState<'graph' | 'concept'>('graph');

  return (
    <div className="appShell">
      <TopBar onViewChange={setView} view={view} />
      {view === 'graph' ? (
        <div className="workspace">
          <Sidebar />
          <FocusGraph />
          <Inspector />
        </div>
      ) : (
        <ConceptCanvas />
      )}
    </div>
  );
}

export default App;
