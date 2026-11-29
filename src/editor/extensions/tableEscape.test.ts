import { Editor } from '@tiptap/core';
import { TextSelection } from '@tiptap/pm/state';
import { afterEach, describe, expect, it } from 'vitest';
import { editorExtensions } from './index';

let editor: Editor;
afterEach(() => editor?.destroy());

const TABLE = '<table><tr><th>A</th><th>B</th></tr><tr><td>c</td><td>d</td></tr></table>';

function cursorAt(text: string, offset = 0) {
  let target = -1;
  editor.state.doc.descendants((node, pos) => {
    if (target === -1 && node.isText && node.text === text) target = pos + offset;
  });
  editor.view.dispatch(editor.state.tr.setSelection(TextSelection.create(editor.state.doc, target)));
}

function press(key: string): boolean {
  const event = new KeyboardEvent('keydown', { key });
  return Boolean(editor.view.someProp('handleKeyDown', (handler) => handler(editor.view, event)));
}

describe('escaping above a table at the top of the document', () => {
  it('← at the start of the first cell adds an empty paragraph above and moves the cursor there', () => {
    editor = new Editor({ extensions: editorExtensions, content: TABLE });
    cursorAt('A', 0);
    expect(press('ArrowLeft')).toBe(true);
    expect(editor.state.doc.child(0).type.name).toBe('paragraph');
    expect(editor.state.doc.child(1).type.name).toBe('table');
    expect(editor.state.selection.from).toBe(1);
  });

  it('does nothing when a paragraph is already above the table', () => {
    editor = new Editor({ extensions: editorExtensions, content: `<p>x</p>${TABLE}` });
    cursorAt('A', 0);
    press('ArrowLeft');
    // (문서가 표로 끝나면 TrailingNode가 뒤에 빈 문단을 붙이므로 개수가 아니라 앞쪽 노드를 본다)
    expect(editor.state.doc.child(0).textContent).toBe('x');
    expect(editor.state.doc.child(1).type.name).toBe('table');
  });

  it('does nothing outside the first row or away from the start of the first cell', () => {
    editor = new Editor({ extensions: editorExtensions, content: TABLE });
    // 다른 플러그인(표 이동, 갭 커서)도 화살표 키를 처리하므로 반환값이 아니라 문서가 그대로인지 본다.
    for (const [text, offset, key] of [['c', 0, 'ArrowLeft'], ['c', 0, 'ArrowUp'], ['B', 0, 'ArrowLeft'], ['A', 1, 'ArrowLeft']] as const) {
      cursorAt(text, offset);
      press(key);
      expect(editor.state.doc.child(0).type.name).toBe('table');
    }
  });
});
