import { Extension } from '@tiptap/core';
import { Plugin, PluginKey, TextSelection, type EditorState } from '@tiptap/pm/state';
import type { EditorView } from '@tiptap/pm/view';

// 문서 맨 위가 표이면 표 앞에 글을 쓸 방법이 없다(표 위로 커서를 옮길 곳이 없음). 그래서 표의 첫 행에서 ↑를 누르거나
// 첫 셀 맨 앞에서 ←를 누르면 표 앞에 빈 문단을 하나 만들고 그리로 커서를 옮긴다(Typora와 같은 동작).
// 단축키(keymap.json)로 다시 매핑할 "명령"이 아니라 커서 이동 동작이므로 레지스트리 커맨드로 만들지 않는다.

const key = new PluginKey('markwizTableEscape');

// 커서가 문서 첫 노드인 표의 첫 행, 그 셀의 첫 문단 안에 있으면 그 셀의 깊이를 돌려준다.
function firstRowCellDepth(state: EditorState): number | null {
  const { selection } = state;
  if (!(selection instanceof TextSelection) || !selection.empty) return null;
  const $pos = selection.$from;
  for (let depth = $pos.depth; depth > 0; depth -= 1) {
    const role = $pos.node(depth).type.spec.tableRole;
    if (role !== 'table') continue;
    // 표가 문서의 첫 노드인가(표 바로 위가 문서 시작)
    if (depth !== 1 || $pos.before(depth) !== 0) return null;
    // 첫 행인가, 셀 안의 첫 블록인가
    if ($pos.index(depth) !== 0) return null;
    const cellDepth = depth + 2;
    if ($pos.depth < cellDepth + 1 || $pos.index(cellDepth) !== 0) return null;
    return cellDepth;
  }
  return null;
}

function insertParagraphBeforeTable(view: EditorView): boolean {
  const paragraph = view.state.schema.nodes.paragraph;
  if (!paragraph) return false;
  const tr = view.state.tr.insert(0, paragraph.create());
  tr.setSelection(TextSelection.create(tr.doc, 1)).scrollIntoView();
  view.dispatch(tr);
  return true;
}

export const TableEscape = Extension.create({
  name: 'tableEscape',

  addProseMirrorPlugins() {
    return [
      new Plugin({
        key,
        props: {
          handleKeyDown(view, event) {
            if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return false;
            if (event.key !== 'ArrowUp' && event.key !== 'ArrowLeft') return false;
            const cellDepth = firstRowCellDepth(view.state);
            if (cellDepth === null) return false;
            const $pos = view.state.selection.$from;
            if (event.key === 'ArrowLeft') {
              // 첫 셀(행의 첫 칸)의 맨 앞에서만
              if ($pos.index(cellDepth - 1) !== 0 || $pos.parentOffset !== 0) return false;
            } else if (!view.endOfTextblock('up')) {
              // 셀 안 여러 줄 중 아래 줄에서 누른 ↑는 평소처럼 윗줄로 간다.
              return false;
            }
            return insertParagraphBeforeTable(view);
          },
        },
      }),
    ];
  },
});
