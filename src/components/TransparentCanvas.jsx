import './TransparentCanvas.css';

export default function TransparentCanvas({ active, children }) {
  return <main className={active ? 'transparent-canvas is-active' : 'transparent-canvas'}>{children}</main>;
}
