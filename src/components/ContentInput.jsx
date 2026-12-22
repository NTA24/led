import { useState } from 'react';
import './ContentInput.css';

export default function ContentInput({ onSubmit }) {
  const [content, setContent] = useState('');

  function handleSubmit(event) {
    event.preventDefault();
    onSubmit(content.trim());
  }

  return (
    <form className="content-input" onSubmit={handleSubmit}>
      <input
        type="text"
        value={content}
        onChange={(event) => setContent(event.target.value)}
        placeholder="Nhập nội dung…"
        aria-label="Nội dung chạy LED"
        autoComplete="off"
      />
    </form>
  );
}
