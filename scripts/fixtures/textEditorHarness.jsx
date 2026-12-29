import React, { useCallback, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import PrepTextBoxesLayer from '../../app/resources/prep/PrepTextBoxesLayer';
import { getPrepTextClickOffset, resizePrepTextEditor } from '../../app/resources/prep/prepTextEditorDOM';

function Harness() {
  const [config, setConfig] = useState(null);
  const refs = useRef({});
  const blur = useRef(null);
  const pendingEdit = useRef(null);
  const current = useRef(config);
  current.current = config;
  window.configure = setConfig;
  const resize = useCallback(id => resizePrepTextEditor(refs.current[id], Boolean(current.current?.box.height)), []);
  if (!config) return null;
  return <div style={{position:'relative',width:1400,height:1100,fontFamily:'Arial'}}
    onMouseDown={() => { if (config.editing) window.boardMouseDowns += 1; }}
    onDoubleClick={(event) => {
      // As the classroom does: the cursor goes to the letter that was pressed.
      const label = event.target.closest('.prep-text-box__label');
      if (!label) return;
      pendingEdit.current = { id:'qa', offset:getPrepTextClickOffset(label,event.clientX,event.clientY,config.box.text.length), scrollTop:label.scrollTop, scrollLeft:label.scrollLeft };
      setConfig(c=>({...c,editing:true}));
    }}>
    <PrepTextBoxesLayer textBoxes={[config.box]} isPdf={config.isPdf} pdfCurrentPage={1}
      activeTextId={config.editing ? 'qa' : null} selected={[]} annotationScale={config.scale}
      darkPage={false} onMoveStart={() => {}} pendingEdit={pendingEdit}
      blurDebounceRef={blur} startWidthResize={() => {}}
      textAreaRefs={refs} updateTextBoxText={(_,text) => setConfig(c=>({...c,box:{...c.box,text}}))}
      handleTextBoxBlur={() => {}} autoResizeTextarea={resize} startFontSizeResize={() => {}}
      textPlaceholder="Type text"/>
  </div>;
}
window.boardMouseDowns = 0;
createRoot(document.getElementById('root')).render(<Harness/>);
