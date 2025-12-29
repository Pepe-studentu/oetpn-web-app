import { ReactFlowProvider } from 'reactflow';
import Canvas from './components/Canvas';
import './App.css';

function App() {
  return (
    <ReactFlowProvider>
      <div className="app">
        <Canvas />
      </div>
    </ReactFlowProvider>
  );
}

export default App;
