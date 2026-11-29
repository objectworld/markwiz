import type { Editor } from '@tiptap/core';
import { TextSelection } from '@tiptap/pm/state';

// 종이의 빈 여백(좌우 안쪽 여백, 문서 아래 빈 공간)이나 작업 영역의 빈 곳을 눌렀을 때 커서를 둘 자리.
// 예전에는 무조건 문서 끝(focus('end'))으로 보냈는데, 그러면 넓은 표 옆 여백을 눌렀을 때 커서가 맨 아래로 튄다.
// 이제는 누른 높이의 줄(문서 본문 폭 안으로 좌표를 끌어온 위치)에 커서를 둔다. 문서 내용보다 아래를 누르면 지금처럼 끝으로 간다.
export function placeCaretNearPoint(editor: Editor, clientX: number, clientY: number): void {
  const { view } = editor;
  const rect = view.dom.getBoundingClientRect();
  if (clientY >= rect.bottom) {
    editor.commands.focus('end');
    return;
  }
  // 본문 상자 안쪽 1px로 끌어와야 posAtCoords가 그 줄의 맨 앞/맨 끝 글자를 찾는다.
  const left = Math.min(rect.right - 1, Math.max(rect.left + 1, clientX));
  const top = Math.min(rect.bottom - 1, Math.max(rect.top + 1, clientY));
  const found = view.posAtCoords({ left, top });
  if (!found) {
    editor.commands.focus('end');
    return;
  }
  const selection = TextSelection.near(view.state.doc.resolve(found.pos));
  view.dispatch(view.state.tr.setSelection(selection));
  view.focus();
}
