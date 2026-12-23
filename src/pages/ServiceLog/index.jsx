import {Button, ConfigProvider, message, Select, Space, Switch, Typography} from "antd";
import {ReloadOutlined} from "@ant-design/icons";
import React, {useCallback, useEffect, useRef, useState} from "react";
import i18n from "i18next";
import {ProCard, ProConfigProvider} from "@ant-design/pro-components";
import {getAntdLocale, getProIntl} from "../../locales/antdLocale";
import {useTheme} from "../../hooks/useTheme";

const MONACO_KEY = 'panel.serviceLog.monaco';
const LOG_HEIGHT = 'calc(100vh - 280px)';

export default function ServiceLog() {
    const currentLocale = getAntdLocale(i18n.resolvedLanguage);
    const {theme} = useTheme();
    const [lines, setLines] = useState(1000);
    const [auto, setAuto] = useState(true);
    const [log, setLog] = useState('加载中...');
    const [status, setStatus] = useState('');
    const [monaco, setMonaco] = useState(null);
    const [monacoEnabled, setMonacoEnabled] = useState(() => localStorage.getItem(MONACO_KEY) !== '0');
    const [monacoLoading, setMonacoLoading] = useState(false);
    const preRef = useRef(null);
    const monacoContainerRef = useRef(null);
    const editorRef = useRef(null);
    const debounceFrame = useRef(null);
    const followRef = useRef(true);
    const loadingRef = useRef(false);
    const logRef = useRef(log);
    logRef.current = log;

    const load = useCallback(async () => {
        if (loadingRef.current) return;
        loadingRef.current = true;
        try {
            const res = await fetch(`/api/service/log?lines=${lines}`, {credentials: 'same-origin', cache: 'no-store'});
            if (res.status === 401) {
                setLog('未登录或会话已过期，请先登录面板后重新打开此页面。');
                setStatus('未登录');
                return;
            }
            const data = await res.json();
            if (data.code !== 200) {
                setStatus(data.msg || '加载失败');
                return;
            }
            setLog(data.data || '暂无日志');
            setStatus('更新于 ' + new Date().toLocaleTimeString());
        } catch (e) {
            setStatus('加载失败: ' + e);
        } finally {
            loadingRef.current = false;
        }
    }, [lines]);

    useEffect(() => {
        void load();
    }, [load]);

    useEffect(() => {
        if (!auto) return;
        const timer = setInterval(() => void load(), 2000);
        return () => clearInterval(timer);
    }, [auto, load]);

    useEffect(() => {
        if (monaco) return;
        const el = preRef.current;
        if (el && followRef.current) el.scrollTop = el.scrollHeight;
    }, [monaco, log]);

    useEffect(() => {
        if (!monaco) return;
        const el = monacoContainerRef.current;
        if (!el) return;
        const view = monaco.editor.create(el, {
            value: logRef.current,
            language: 'java',
            theme: theme === 'dark' ? 'vs-dark' : 'vs',
            readOnly: true,
            automaticLayout: true,
        });
        editorRef.current = view;
        if (followRef.current) view.revealLine(view.getModel().getLineCount());
        return () => {
            editorRef.current = null;
            view.dispose();
        };
    }, [monaco, theme]);

    useEffect(() => {
        if (!monaco) return;
        const view = editorRef.current;
        if (!view) return;
        if (debounceFrame.current !== null) return;
        debounceFrame.current = requestAnimationFrame(() => {
            debounceFrame.current = null;
            const current = editorRef.current;
            if (!current) return;
            const model = current.getModel();
            if (!model) return;
            if (model.getValue() !== logRef.current) model.setValue(logRef.current);
            if (followRef.current) current.revealLine(model.getLineCount());
        });
    }, [monaco, log]);

    useEffect(() => () => {
        cancelAnimationFrame(debounceFrame.current);
        debounceFrame.current = null;
        // The Monaco effect disposes the editor when unmounting.
    }, []);

    async function loadEditor() {
        setMonacoLoading(true);
        try {
            setMonaco(await import('monaco-editor'));
        } catch {
            message.error('Monaco 加载失败');
            localStorage.setItem(MONACO_KEY, '0');
            setMonacoEnabled(false);
        } finally {
            setMonacoLoading(false);
        }
    }

    function toggleEditor(checked) {
        localStorage.setItem(MONACO_KEY, checked ? '1' : '0');
        setMonacoEnabled(checked);
        if (checked) void loadEditor();
        else setMonaco(null);
    }

    useEffect(() => {
        if (monacoEnabled) void loadEditor();
    }, []);

    const onScroll = event => {
        const el = event.currentTarget;
        followRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
    };

    return (
        <ConfigProvider locale={currentLocale}>
            <ProConfigProvider intl={getProIntl(i18n.resolvedLanguage)}>
                <ProCard
                    title="系统日志"
                    extra={<Space wrap>
                        <Typography.Text type="secondary" style={{fontSize: 12}}>{status}</Typography.Text>
                        <Select
                            style={{width: 130}}
                            value={lines}
                            onChange={setLines}
                            options={[
                                {value: 500, label: '最近 500 行'},
                                {value: 1000, label: '最近 1000 行'},
                                {value: 3000, label: '最近 3000 行'},
                                {value: 5000, label: '最近 5000 行'},
                            ]}
                        />
                        <Space size={6}>
                            <Switch size="small" checked={auto} onChange={setAuto}/>
                            <span>自动刷新</span>
                        </Space>
                        <Space size={6}>
                            <Switch size="small" checked={monacoEnabled} loading={monacoLoading} onChange={toggleEditor}/>
                            <span>用 Monaco 查看日志</span>
                        </Space>
                        <Button type="primary" icon={<ReloadOutlined/>} onClick={() => void load()}>刷新</Button>
                    </Space>}
                >
                    {monaco ? (
                        <div
                            ref={monacoContainerRef}
                            style={{height: LOG_HEIGHT, minHeight: 300, width: '100%'}}
                        />
                    ) : (
                        <div
                            ref={preRef}
                            className="scrollbar"
                            onScroll={onScroll}
                            style={{
                                height: LOG_HEIGHT,
                                minHeight: 300,
                                overflow: 'auto',
                                whiteSpace: 'pre-wrap',
                                wordBreak: 'break-all',
                                fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
                                fontSize: 13,
                                lineHeight: 1.6,
                            }}
                        >
                            {log}
                        </div>
                    )}
                </ProCard>
            </ProConfigProvider>
        </ConfigProvider>
    );
}
