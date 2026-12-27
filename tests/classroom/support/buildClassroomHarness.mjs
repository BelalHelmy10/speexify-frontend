import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import ts from "typescript";
import * as sass from "sass";

const root = path.resolve(import.meta.dirname, "../../..");

export function buildClassroomHarness({ entry: entryFile = null, callOnly = false, realLobby = false, liveVideo = false, realPrep = false, realChannel = false, realReadyCheck = false, realPicker = false } = {}) {
  const modules = [];
  const ids = new Map();

  function bundle(file) {
    if (ids.has(file)) return ids.get(file);
    const id = modules.length;
    ids.set(file, id);
    modules.push("");

    const localRequire = createRequire(file);
    let source = fs.readFileSync(file, "utf8");
    const relativePath = path.relative(root, file);
    if (liveVideo && relativePath === "scripts/fixtures/unifiedClassroomHarness.jsx") {
      source = source.replace('window.JitsiMeetExternalAPI = window.MockCall;', 'window.JitsiMeetExternalAPI = window.LiveJitsiAPI;');
    }
    const shellDirectory = "app/classroom/[sessionId]/";

    if (
      relativePath.startsWith(shellDirectory)
      && !(realLobby && relativePath.endsWith("useClassroomLobby.js"))
      && ![
        "ClassroomShell.jsx",
        "ClassroomResourceWorkspace.jsx",
        "MobileClassroomLayout.jsx",
        "classroomHelpers.js",
        "classroomTime.js",
        "classroomText.js",
        "ClassroomLeaveConfirmModal.jsx",
        "classroomCopy.js",
        "ClassroomControlBar.jsx",
        "ClassroomHeaderBar.jsx",
        "ClassroomHostMenu.jsx",
        "ClassroomMediaButton.jsx",
        "ClassroomConnectionBanner.jsx",
        "useClassroomVideoModeration.js",
        "usePeerCallCheck.js",
        "ClassroomRaiseHand.jsx",
        "ClassroomScreenShare.jsx",
        "useClassroomScreenStream.js",
        "ClassroomScreenStage.jsx",
        "ClassroomParticipantsModal.jsx",
        "ClassroomWaitingRoom.jsx",
        "ClassroomChat.jsx",
        "ClassroomUnreadBadge.jsx",
        // Plan B (switch to a backup meeting). The shell calls its hook and
        // the control bar shows its button, so an empty stand-in crashed
        // every classroom test.
        "ClassroomBackupMeeting.jsx",
        // The fix-it guide behind the mic and camera warnings.
        "ClassroomDeviceGuide.jsx",
        ...(realReadyCheck ? ["ClassroomReadyCheck.jsx"] : []),
        // The real picker, instead of three plain buttons.
        ...(realPicker ? [
          "ClassroomResourcePickerModal.jsx",
          "ClassroomPrivateLook.jsx",
          "useClassroomStage.js",
          "useLessonPlace.js",
          "classroomRecentMaterials.js",
        ] : []),
      ].includes(path.basename(file))
    ) {
      source = "module.exports = {__esModule:true, default: () => null};";
      if (relativePath.endsWith("ClassroomResourcePickerModal.jsx")) {
        source = `const React = require('react'); module.exports = {__esModule:true, default: ({isOpen,onShare}) => isOpen ? React.createElement('div',{className:'test-picker'},...['a','b','c'].map(id => React.createElement('button',{key:id,onClick:()=>onShare(id)},'Open '+id))) : null};`;
      }
      if (relativePath.endsWith("ClassroomCaptions.jsx")) {
        source += "module.exports.ClassroomCaptionsButton=()=>null;module.exports.ClassroomCaptionsOverlay=()=>null;module.exports.useClassroomCaptions = () => ({});";
      }
      if (relativePath.endsWith("ClassroomScreenShare.jsx")) {
        source += "module.exports.ClassroomScreenShareButton=()=>null;module.exports.ClassroomScreenShareBanner=()=>null;module.exports.ClassroomScreenShareConfirmModal=()=>null;module.exports.useClassroomScreenShare = () => ({});";
      }
      if (relativePath.endsWith("useClassroomLobby.js")) {
        source += "module.exports.useClassroomLobby = () => ({canJoin:true});";
      }
      // Learners pass a ready check before the call. Unless a test asks for
      // the real one, they pass it at once with everything working (or with
      // window.testDeviceProblems), so call tests start where they did.
      if (relativePath.endsWith("ClassroomReadyCheck.jsx")) {
        source = "const React=require('react');module.exports={__esModule:true,default:({onJoin})=>{React.useEffect(()=>{onJoin&&onJoin({problems:window.testDeviceProblems||{}});},[]);return null;}};";
      }
    }

    if (relativePath === "hooks/useAuth.js") {
      source = "module.exports={__esModule:true,default:()=>({user:{id:window.testUserId||'test-user'}})};";
    }
    if (relativePath === "lib/api.js") {
      source = `module.exports={__esModule:true,default:{get:async(url)=>{if(url.endsWith('/lobby/status')) {window.lobbyStatusChecks=(window.lobbyStatusChecks||0)+1;if(window.testLobbyStatusFails) throw new Error('Network Error');return {data:{lobbyEnabled:true,status:window.testLobbyStatus||'waiting'}};}if(url.endsWith('/backup-meeting')) return {data:window.testBackupMeeting||{active:false}};if(url.endsWith('/screen-share/ice')) return {data:{iceServers:[]}};if(url.endsWith('/screen-share/room')) return {data:window.testScreenRoom||{enabled:false}};if(url.endsWith('/materials')) await new Promise(resolve=>setTimeout(resolve,20));return {data:url.endsWith('classroom-state') ? {state:window.testState.state} : {materials:window.testState.materials||[]}}},patch:async(url,body)=>{if(url.endsWith('/backup-meeting')){(window.backupPatches||=[]).push(body);return {data:{...window.testBackupMeeting,...body}};}(window.statePatches||=[]).push(body.state);if(window.testPatchFailures>0){window.testPatchFailures-=1;throw new Error('Network Error');}return {data:{state:body.state}};},put:async(url,body)=>{window.testState.saved.push(body);return {data:{}}},post:async(url,body)=>{(window.apiPosts||=[]).push({url,body});if(url.endsWith('/materials')&&window.testUploadedMaterial)return {data:{material:window.testUploadedMaterial}};if(url.endsWith('/backup-meeting')){(window.backupPosts||=[]).push(body);if(window.testBackupReply)return window.testBackupReply(body);}return {data:{}};},delete:async()=>({data:{active:false}})}};`;
    }
    if (relativePath === "app/resources/prep/useClassroomChannel.js" && !realChannel) {
      source = `const React=require('react');const send=message=>{window.testState.messages.push(message);window.onClassroomSend?.(message);};const subscribe=fn=>{window.channelSubscribers.add(fn);return ()=>window.channelSubscribers.delete(fn)};const isLinkQuiet=()=>Boolean(window.testLinkQuiet);const getLinkHeardAt=()=>window.testLinkDown?0:Date.now();exports.useClassroomChannel = ()=>{const [ready,setReady]=React.useState(true);window.setChannelReady=setReady;return React.useMemo(()=>({ready,status:ready?'ready':'reconnecting',send,subscribe,isLinkQuiet,getLinkHeardAt,reconnectAttempt:window.testReconnectAttempt||0,reconnectFailed:Boolean(window.testReconnectFailed),retryNow:()=>{window.channelRetries=(window.channelRetries||0)+1}}),[ready])};`;
    }
    if (relativePath === "app/resources/prep/PrepShell.jsx" && !realPrep) {
      source = `const React=require('react');module.exports={__esModule:true,default:({resource,isActive})=>React.createElement('div',{'data-resource':resource._id,'data-active':isActive,className:'classroom-test-content'},React.createElement('h2',null,resource.title),React.createElement('textarea',{'aria-label':'Lesson notes'}))};`;
    }
    if (realPrep && ["app/resources/prep/PrepBreadcrumbs.jsx", "app/resources/prep/PrepInfoSidebar.jsx"].includes(relativePath)) {
      source = "module.exports={__esModule:true,default:()=>null};";
    }
    if (file.endsWith("/legacy/build/pdf.min.mjs")) {
      source = `exports.GlobalWorkerOptions={};exports.version='test';exports.getDocument=()=>({destroy:async()=>{},promise:new Promise(resolve=>setTimeout(()=>resolve({numPages:2,destroy:async()=>{},getPage:async(number)=>({getAnnotations:async()=>(window.testPageLinks||{})[number]||[],getViewport:({scale})=>({width:600*scale,height:840*scale,convertToViewportRectangle:([x1,y1,x2,y2])=>[x1*scale,(840-y1)*scale,x2*scale,(840-y2)*scale]}),render:()=>({promise:Promise.resolve(),cancel:()=>{}})})}),300))});`;
    }
    if (file.endsWith("/app/i18n.js")) {
      // Real classroom text in the page's language, so tests read what learners
      // see. Like
      // the real module, return the same object every time: a new one per
      // call made the PDF viewer re-render in an endless loop.
      source = "const load=(m)=>m.default||m;const dicts={en:load(require('@/locales/en/classroom.json')),ar:load(require('@/locales/ar/classroom.json'))};const picker={en:load(require('@/locales/en/resources.json')),ar:load(require('@/locales/ar/resources.json'))};const empty={};exports.getDictionary = (locale, ns) => ns === 'classroom' ? (dicts[locale] || dicts.en) : (ns === 'resources' && " + realPicker + ") ? (picker[locale] || picker.en) : empty; exports.t = (dict, key, vars) => String(dict && dict[key] !== undefined ? dict[key] : key).replace(/\\{(\\w+)\\}/g, (all, name) => (vars && vars[name] !== undefined ? vars[name] : all));";
    }
    // The page address decides the classroom language (?locale=ar → /ar/...).
    if (/node_modules\/next\/navigation(\.js)?$/.test(file)) {
      source = "const ar=()=>new URLSearchParams(location.search).get('locale')==='ar';exports.usePathname=()=>ar()?'/ar/classroom/tabs-test':'/classroom/tabs-test';exports.useRouter=()=>({push(){},replace(){},back(){},refresh(){}});exports.useSearchParams=()=>new URLSearchParams(location.search);exports.useParams=()=>({sessionId:'tabs-test'});";
    }
    // A plain link (the ready check's Back button).
    if (/node_modules\/next\/link(\.js)?$/.test(file)) {
      source = "const React=require('react');module.exports={__esModule:true,default:({href,prefetch,children,...rest})=>React.createElement('a',{href,...rest},children)};";
    }
    // Default import, as Next.js gives `import dict from "./x.json"`.
    if (file.endsWith(".json")) source = `module.exports = {__esModule: true, default: ${source}}`;

    // JSON (locale files) is already plain CommonJS after the line above.
    if (!file.includes("node_modules") && !file.endsWith(".json")) {
      source = ts.transpileModule(source, {
        fileName: file.endsWith(".mjs") ? file.replace(/\.mjs$/, ".js") : file,
        compilerOptions: {
          jsx: ts.JsxEmit.ReactJSX,
          module: ts.ModuleKind.CommonJS,
          target: ts.ScriptTarget.ES2020,
        },
      }).outputText;
    }

    source = source.replace(/require\(["']([^"']+)["']\)/g, (_match, name) => {
      let resolved;
      if (name.startsWith("@/")) {
        resolved = path.join(root, name.slice(2));
        if (!fs.existsSync(resolved)) {
          resolved = [".js", ".jsx", ".mjs"]
            .map((extension) => resolved + extension)
            .find((candidate) => fs.existsSync(candidate));
        }
        return `require(${bundle(resolved)})`;
      }
      try {
        resolved = localRequire.resolve(name);
      } catch {
        resolved = localRequire.resolve(`${name}.jsx`);
      }
      return `require(${bundle(resolved)})`;
    });

    modules[id] = `function(require,module,exports){${source}\n}`;
    return id;
  }

  const entry = bundle(path.join(root, entryFile || (callOnly ? "scripts/fixtures/classroomCallHarness.jsx" : "scripts/fixtures/unifiedClassroomHarness.jsx")));
  const script = `const process={env:{NODE_ENV:'development'}};const modules=[${modules.join(",")}];const cache={};function require(id){if(!cache[id]){const m=cache[id]={exports:{}};modules[id](require,m,m.exports)}return cache[id].exports}require(${entry});`;
  // The same stylesheets the classroom loads in production (app/layout.js
  // and app/classroom/layout.js), so layout tests see what learners see.
  const css = ["app/globals.scss", "styles/resources.scss", "styles/classroom-experience.scss"]
    .map((file) => sass.compile(path.join(root, file), {
      logger: sass.Logger.silent,
      loadPaths: [path.join(root, "styles"), root],
    }).css)
    .join("\n");

  return { script, css };
}
