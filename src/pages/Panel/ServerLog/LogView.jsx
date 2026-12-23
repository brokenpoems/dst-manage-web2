import {message, Select, Space, Switch} from 'antd';
import {useEffect, useRef, useState} from 'react';
import {useTranslation} from 'react-i18next';
import {useLogStream} from '../../../hooks/useLogStream';
import {useTheme} from '../../../hooks/useTheme';

const DEFAULT_MAX_LINES = 2000;
const MAX_LINES_OPTIONS = [500, 1000, 2000, 5000, 10000];
const MAX_LINES_KEY = 'panel.serverLog.maxLines';
const FLUSH_INTERVAL = 150;
const MONACO_KEY = 'panel.serverLog.monaco';

function charsLimitFor(maxLines) {
    return Math.min(4 * 1024 * 1024, Math.max(256 * 1024, maxLines * 512));
}

// Bound the queue when events arrive, even if a background tab suspends painting.
function appendLog(buffer, text, maxLines, maxChars) {
    const lines = text.slice(1 - maxChars).split(/\r\n?|\n/).slice(-maxLines);
    for (const line of lines) {
        buffer.lines.push(line + '\n');
        buffer.chars += line.length + 1;
    }
    if (buffer.lines.length <= maxLines && buffer.chars <= maxChars) return;

    // Drop a batch so that a full editor need not be rebuilt on every log event.
    let drop = 0;
    while (drop < buffer.lines.length - 1 &&
           (buffer.lines.length - drop > maxLines * 0.9 || buffer.chars > maxChars * 0.9)) {
        buffer.chars -= buffer.lines[drop++].length;
    }
    buffer.lines.splice(0, drop);
    buffer.rendered = 0;
}

export default function LogView({clusterName, levelName}) {
    const {t} = useTranslation();
    const {theme} = useTheme();
    const [loading, setLoading] = useState(false);
    const [monaco, setMonaco] = useState(null);
    const [monacoEnabled, setMonacoEnabled] = useState(() => localStorage.getItem(MONACO_KEY) !== '0');
    const [maxLines, setMaxLines] = useState(() => {
        const saved = Number(localStorage.getItem(MAX_LINES_KEY));
        return MAX_LINES_OPTIONS.includes(saved) ? saved : DEFAULT_MAX_LINES;
    });
    const maxLinesRef = useRef(maxLines);
    maxLinesRef.current = maxLines;
    const container = useRef(null);
    const editor = useRef(null);
    const logs = useRef({lines: [], chars: 0, rendered: 0});
    const frame = useRef(null);

    function flush() {
        const output = container.current;
        const buffer = logs.current;
        if (!output || buffer.rendered === buffer.lines.length) return;
        const added = buffer.lines.slice(buffer.rendered).join('');
        if (editor.current) {
            const model = editor.current.getModel();
            if (buffer.rendered === 0) {
                model.setValue(added);
            } else {
                const end = model.getFullModelRange().collapseToEnd();
                model.applyEdits([{range: end, text: added}]);
            }
            editor.current.revealLine(model.getLineCount());
        } else {
            if (buffer.rendered === 0) output.textContent = added;
            else output.firstChild.appendData(added);
            output.scrollTop = output.scrollHeight;
        }
        buffer.rendered = buffer.lines.length;
    }

    // Keep the stream connected while the optional editor downloads.
    useLogStream({
        clusterName, levelName,
        onLog(line) {
            const limit = maxLinesRef.current;
            appendLog(logs.current, line, limit, charsLimitFor(limit));
            if (frame.current !== null) return;
            frame.current = window.setTimeout(() => {
                frame.current = null;
                flush();
            }, FLUSH_INTERVAL);
        },
    });

    useEffect(() => () => {
        clearTimeout(frame.current);
        frame.current = null;
    }, []);
    useEffect(() => {
        if (monaco) return;
        const output = container.current;
        if (!output) return;
        output.textContent = logs.current.lines.join('');
        logs.current.rendered = logs.current.lines.length;
        output.scrollTop = output.scrollHeight;
    }, [monaco]);
    useEffect(() => {
        if (!monaco) return;
        const output = container.current;
        const value = logs.current.lines.join('');
        logs.current.rendered = logs.current.lines.length;
        output.textContent = '';
        const view = monaco.editor.create(output, {
            value,
            language: 'java',
            theme: theme === 'dark' ? 'vs-dark' : 'vs',
            readOnly: true,
            automaticLayout: true,
        });
        editor.current = view;
        view.revealLine(view.getModel().getLineCount());
        return () => {
            editor.current = null;
            view.dispose();
            output.textContent = '';
        };
    }, [monaco, theme]);

    async function loadEditor() {
        setLoading(true);
        try {
            setMonaco(await import('monaco-editor'));
        } catch {
            message.error(t('customCommands.load.error'));
            localStorage.setItem(MONACO_KEY, '0');
            setMonacoEnabled(false);
        } finally {
            setLoading(false);
        }
    }

    function closeEditor() {
        logs.current.rendered = 0;
        setMonaco(null);
    }

    function toggleEditor(checked) {
        localStorage.setItem(MONACO_KEY, checked ? '1' : '0');
        setMonacoEnabled(checked);
        if (checked) void loadEditor();
        else closeEditor();
    }

    function changeMaxLines(value) {
        localStorage.setItem(MAX_LINES_KEY, String(value));
        setMaxLines(value);
        const buffer = logs.current;
        const maxChars = charsLimitFor(value);
        let drop = 0;
        while (drop < buffer.lines.length &&
               (buffer.lines.length - drop > value || buffer.chars > maxChars)) {
            buffer.chars -= buffer.lines[drop++].length;
        }
        if (drop > 0) {
            buffer.lines.splice(0, drop);
            buffer.rendered = 0;
            flush();
        }
    }

    useEffect(() => {
        if (monacoEnabled) void loadEditor();
    }, []);

    return <>
        <Space size={12} wrap>
            <Space size={6}>
                <span>最多保留</span>
                <Select style={{width: 130}} value={maxLines} onChange={changeMaxLines}
                        options={MAX_LINES_OPTIONS.map(value => ({value, label: `${value} 行`}))}/>
            </Space>
            <Space size={6}>
                <Switch size="small" checked={monacoEnabled} loading={loading}
                        onChange={toggleEditor}/>
                <span>{t('panel.serverLog.openEditor')}</span>
            </Space>
        </Space>
        <div ref={container} style={monaco ? {height: 304} : {
            height: 304, overflow: 'auto', marginTop: 8, whiteSpace: 'pre', fontFamily: 'monospace',
        }}/>
    </>;
}
