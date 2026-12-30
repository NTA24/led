// Centrifugo supplies all text. Each role styles one line of display_message.
const welcome = ['brand', 'heading', 'name', 'title'];
export const greetingLayouts = new Map([
  ['WELCOME_MORNING', [...welcome, 'wish']],
  ['WELCOME', welcome],
  ['BIRTHDAY', [...welcome, 'wish']],
  ['WELCOME_GROUP', ['brand', 'heading']],
]);

export function getGreetingLines(type, text) {
  const lines = text.split(/\r\n?|\n/);
  const layout = greetingLayouts.get(type);
  if (lines.length === 1) return [{ role: 'name', text }];

  return lines.map((line, index) => {
    let role = layout[index];
    if (type === 'WELCOME_GROUP' && index >= 2) {
      role = index % 2 === 0 ? 'name' : 'title';
    }
    return { role: role ?? layout[layout.length - 1], text: line };
  });
}
