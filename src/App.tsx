import { FocusGraph } from './components/FocusGraph';
import { Inspector } from './components/Inspector';
import { Sidebar } from './components/Sidebar';
import { TopBar } from './components/TopBar';

function App() {
  return (
    <div className="appShell">
      <TopBar />
      <div className="workspace">
        <Sidebar />
        <FocusGraph />
        <Inspector />
      </div>
    </div>
  );
}

export default App;
