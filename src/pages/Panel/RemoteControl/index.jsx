import React, {useEffect, useRef, useState} from "react";
import {useTranslation} from "react-i18next";

import {Button, Divider, Input, Popconfirm, Select, Space, message, Spin, Tag} from 'antd';
import {sendCommandApi} from "../../../api/levelApi";
import {followCommandOutput} from "../../../api/commdApi.ts";
import {useLevelsStore} from "../../../store/useLevelsStore.tsx";
import {ProCard} from "@ant-design/pro-components";


const {TextArea} = Input;

export default () => {
    const {t} = useTranslation()
    const levels = useLevelsStore((state) => state.levels)

    useEffect(() => {
        let history = [];
        try {
            history = JSON.parse(localStorage.getItem('history')) || [];
        } catch {
            history = [];
        }
        if (!Array.isArray(history)) history = [];
        const normalized = history.map(item => {
            if (typeof item === 'string') return {type: 'command', value: item};
            if (item && typeof item.value === 'string') {
                return {type: item.type === 'message' ? 'message' : 'command', value: item.value};
            }
            return null;
        }).filter(Boolean);
        setHistoryCommand(normalized)
    }, [])

    function addHistory(value, type = 'command') {
        setHistoryCommand(prev => {
            const next = prev.filter(o => !(o.type === type && o.value === value))
            next.push({type, value})
            localStorage.setItem("history", JSON.stringify(next))
            return next
        })
    }

    function removeHistory(item) {
        setHistoryCommand(prev => {
            const next = prev.filter(o => !(o.type === item.type && o.value === item.value))
            localStorage.setItem("history", JSON.stringify(next))
            return next
        })
    }

    function runCommand(cmd) {
        addHistory(cmd, 'command')
        sendInstruct(cmd)
    }

    const [historyCommand, setHistoryCommand] = useState([])

    const [command, setCommand] = useState('');
    const [command2, setCommand2] = useState('');
    const [spin, setSpin] = useState(false)
    const [echoLog, setEchoLog] = useState(null)
    const echoSessionRef = useRef(0)

    const onchange = (e) => {
        setCommand(e.target.value);
    };
    const onchange2 = (e) => {
        setCommand2(e.target.value);
    };

    const notHasLevels = !levels || levels.length === 0
    const [levelName, setLevelName] = useState(notHasLevels ? "" : levels[0]?.key)

    useEffect(() => {
        if (!levelName && levels && levels.length > 0) {
            setLevelName(levels[0].key)
        }
    }, [levels, levelName])

    function sendInstruct(cmd) {
        if (!levelName) {
            message.warning(t('panel.noLevelsAvailable'))
            return
        }
        if (!cmd) {
            message.warning(t('panel.command.required'))
            return
        }
        setSpin(true)
        sendCommandApi("", levelName, cmd)
            .then(resp => {
                if (resp.code === 200) {
                    message.success(t('panel.command.send.success'))
                    const session = ++echoSessionRef.current
                    setEchoLog(resp.data?.output || '')
                    const offset = Number(resp.data?.offset ?? 0)
                    if (offset > 0) {
                        followCommandOutput("", levelName, offset, (text) => {
                            if (echoSessionRef.current !== session) return
                            setEchoLog(prev => {
                                const base = prev || ''
                                if (!base) return text
                                return base.endsWith('\n') || text.startsWith('\n') ? base + text : base + '\n' + text
                            })
                        }, () => echoSessionRef.current !== session)
                    }
                } else {
                    message.error(t('panel.command.send.error'))
                }
                setSpin(false)
            })
            .catch(() => {
                message.error(t('panel.command.send.error'))
                setSpin(false)
            })
    }

    function sendCommand() {
        if (command === "") {
            message.warning(t('panel.command.required'))
            return
        }
        addHistory(command, 'command')
        sendInstruct(command)
    }

    function resendHistory(item) {
        if (item.type === 'message') {
            setCommand2(item.value)
            sendInstruct(`c_announce"${item.value}"`)
        } else {
            setCommand(item.value)
            sendInstruct(item.value)
        }
    }

    function SentBroad() {
        if (command2 === "") {
            message.warning(t('panel.command.required'))
            return
        }
        const cmd = `c_announce"${command2}"`
        addHistory(command2, 'message')
        sendInstruct(cmd)
    }

    const handleChange = (value) => {
        setLevelName(value)
    }

    const actionBtnStyle = {minWidth: 108, height: 32}

    return (
        <ProCard>

            <Spin spinning={spin} tip={t('panel.command.sending')}>
                <Space size={8} align="center">
                    <span>世界</span>
                    <Select
                        value={levelName}
                        style={{width: 140}}
                        onChange={handleChange}
                        options={(levels || []).map(level => ({
                            value: level.key,
                            label: level.levelName,
                        }))}
                    />
                </Space>

                <Divider/>
                <h4>时间操作</h4>
                <Space size={8} wrap>
                    <Button type="primary" style={actionBtnStyle} onClick={() => runCommand('TheWorld:PushEvent("ms_nextcycle")')}>{t('tooManyItems.skipDay')}</Button>
                    <Button type="primary" style={actionBtnStyle} onClick={() => runCommand('TheWorld:PushEvent("ms_nextphase")')}>{t('tooManyItems.skipPhase')}</Button>
                    <Button type="primary" style={actionBtnStyle} onClick={() => runCommand('TheWorld:PushEvent("ms_setseason", "spring")')}>{t('tooManyItems.enterSpring')}</Button>
                    <Button type="primary" style={actionBtnStyle} onClick={() => runCommand('TheWorld:PushEvent("ms_setseason", "summer")')}>{t('tooManyItems.enterSummer')}</Button>
                    <Button type="primary" style={actionBtnStyle} onClick={() => runCommand('TheWorld:PushEvent("ms_setseason", "autumn")')}>{t('tooManyItems.enterAutumn')}</Button>
                    <Button type="primary" style={actionBtnStyle} onClick={() => runCommand('TheWorld:PushEvent("ms_setseason", "winter")')}>{t('tooManyItems.enterWinter')}</Button>
                </Space>

                <Divider/>
                <h4>天气操作</h4>
                <Space size={8} wrap>
                    <Button type="primary" style={actionBtnStyle} onClick={() => runCommand('TheWorld:PushEvent("ms_forceprecipitation")')}>{t('tooManyItems.startRain')}</Button>
                    <Button type="primary" style={actionBtnStyle} onClick={() => runCommand('TheWorld:PushEvent("ms_forceprecipitation", false)')}>{t('tooManyItems.stopRain')}</Button>
                    <Button type="primary" style={actionBtnStyle} onClick={() => runCommand('TheWorld:PushEvent("ms_startthemoonstorms")')}>{t('tooManyItems.enableMoonStorm')}</Button>
                    <Button type="primary" style={actionBtnStyle} onClick={() => runCommand('TheWorld:PushEvent("ms_stopthemoonstorms")')}>{t('tooManyItems.disableMoonStorm')}</Button>
                </Space>

                <Divider/>
                <h4>存档操作</h4>
                <Space size={8} wrap>
                    <Popconfirm
                        title={t('panel.c_save()')}
                        description={t('panel.save.confirm.desc')}
                        okText={t('panel.y')}
                        cancelText={t('panel.n')}
                        onConfirm={() => runCommand("c_save()")}
                    >
                        <Button type="primary" style={actionBtnStyle}>{t('panel.c_save()')}</Button>
                    </Popconfirm>
                    <Popconfirm
                        title={t('panel.regenerate')}
                        description={t('panel.regenerate.confirm.desc')}
                        okText={t('panel.y')}
                        cancelText={t('panel.n')}
                        onConfirm={() => runCommand("c_regenerateworld()")}
                    >
                        <Button type="primary" style={actionBtnStyle}>{t('panel.regenerate')}</Button>
                    </Popconfirm>
                    {[1, 2, 3, 4, 5, 6].map(day => (
                        <Popconfirm
                            key={day}
                            title={t('panel.rollback')}
                            description={t('panel.rollback.confirm.desc', {day})}
                            okText={t('panel.y')}
                            cancelText={t('panel.n')}
                            onConfirm={() => runCommand(`c_rollback(${day})`)}
                        >
                            <Button type="primary" style={actionBtnStyle}>{t(`panel.rollback${day}`)}</Button>
                        </Popconfirm>
                    ))}
                </Space>

                <Divider/>
                <h4>{t('panel.remote.send.command')}</h4>
                <TextArea value={command} onChange={onchange} rows={3}/>
                <div style={{marginTop: 12}}>
                    <Button type="primary" style={actionBtnStyle} onClick={() => sendCommand()}>
                        {t('panel.remote.send.command')}
                    </Button>
                </div>

                <Divider/>
                <h4>{t('panel.remote.send.message')}</h4>
                <TextArea value={command2} onChange={onchange2} rows={3}/>
                <div style={{marginTop: 12}}>
                    <Button type="primary" style={actionBtnStyle} onClick={() => SentBroad()}>
                        {t('panel.remote.send.message')}
                    </Button>
                </div>

                {echoLog !== null && (
                    <>
                        <Divider/>
                        <h4>{t('panel.command.echo')}</h4>
                        <pre style={{
                            margin: 0,
                            padding: 10,
                            borderRadius: 6,
                            background: 'rgba(128, 128, 128, 0.12)',
                            maxHeight: 240,
                            overflow: 'auto',
                            whiteSpace: 'pre-wrap',
                            wordBreak: 'break-all',
                            fontSize: 12,
                        }}>{echoLog || t('panel.command.noOutput')}</pre>
                    </>
                )}
            </Spin>
            <br/>
            <div>
                {t('panel.remote.send.history')}:
                {historyCommand.map(item => {
                    const label = item.type === 'message' ? `c_announce"${item.value}"` : item.value
                    return (
                        <Tag
                            key={`${item.type}:${item.value}`}
                            closeIcon
                            onClose={() => removeHistory(item)}
                            style={{cursor: 'pointer'}}
                            onClick={(e) => {
                                if (e.target?.closest?.('.ant-tag-close-icon')) return
                                resendHistory(item)
                            }}
                        >{label}</Tag>
                    )
                })}
            </div>

        </ProCard>
    );
}
