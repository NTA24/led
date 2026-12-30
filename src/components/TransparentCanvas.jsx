import './TransparentCanvas.css';

export default function TransparentCanvas({ active, backgroundColor, children }) {
  return (
    <main
      className={active ? 'transparent-canvas is-active' : 'transparent-canvas'}
      style={active ? { backgroundColor } : undefined}
    >
      {children}
    </main>
  );
}
