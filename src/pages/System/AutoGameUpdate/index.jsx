import React, {useEffect, useState} from "react";
import {Alert, Button, message, Popconfirm, Progress, Skeleton, Space, Tabs} from "antd";
import {useParams} from "react-router-dom";
import {useTranslation} from "react-i18next";
import {autoCheck2Api} from "../../../api/autoCheckApi.jsx";
import Recovery from "../AutoGameDown/Recovery.jsx";
import {http} from "../../../utils/http";


export default ()=>{

    const {t} = useTranslation()
    const {cluster} = useParams()
    const [autoChecks, setAutoChecks] = useState([])
    const [loading, setLoading] = useState(true)
    const [updating, setUpdating] = useState(false)
    const [progress, setProgress] = useState(0)
    const [stage, setStage] = useState('')

    useEffect(()=>{
        setLoading(true)
        autoCheck2Api(cluster, "UPDATE_GAME")
            .then(resp => {
                if (resp.code === 200) {
                    setAutoChecks(resp.data)
                }
                setLoading(false)
            })
            .catch(() => {
                setLoading(false)
            })
    }, [])

    useEffect(() => {
        let active = true
        const tick = () => {
            http.get('/api/game/update/status', {headers: {Cluster: cluster}})
                .then(resp => {
                    const body = resp.data
                    if (active && body && body.code === 200 && body.data) {
                        setUpdating(!!body.data.updating)
                        setProgress(Number(body.data.progress) || 0)
                        setStage(body.data.stage || '')
                    }
                })
                .catch(() => {})
        }
        tick()
        const timer = setInterval(tick, 1000)
        return () => {
            active = false
            clearInterval(timer)
        }
    }, [cluster])

    const updateGameOnclick = (isDelete = false) => {
        message.success(t('panel.updating.game'))
        setUpdating(true)
        setProgress(0)
        setStage('preparing')
        http.get('/api/game/update?isDelete=' + isDelete, {timeout: 600000, headers: {Cluster: cluster}})
            .then(resp => {
                const body = resp.data
                if (body && body.code === 200) {
                    message.success(t('panel.update.success'))
                } else {
                    message.warning(`${(body && body.msg) || ''}`)
                    message.warning(t('panel.update.error'))
                }
                setUpdating(false)
            })
            .catch(error => {
                console.log(error)
                setUpdating(false)
            })
    }

    const stageText = stage.includes('download') ? '正在下载'
        : stage.includes('verif') ? '正在校验'
        : stage === 'repairing' ? '正在修复模组下载'
        : stage === 'retrying' ? '正在重试更新'
        : stage === 'preparing' ? '准备更新'
        : stage === 'completed' ? '更新完成' : ''

    return(
        <>
            <Alert
                style={{marginBottom: '12px'}}
                message="以下为整个服务器的全局维护操作，会影响所有存档共用的饥荒服务端与 steamclient 动态库，请确认没有关键世界正在运行。"
                type="warning"
                showIcon
            />
            <Space size={16} wrap style={{marginBottom: updating ? 12 : 0}}>
                <Popconfirm
                    title={t('panel.updateGame.confirm.title')}
                    description={t('panel.updateGame.confirm.desc')}
                    okText={t('panel.updateGame.deleteAndUpdate')}
                    cancelText={t('panel.updateGame.updateOnly')}
                    okButtonProps={{danger: true}}
                    onConfirm={() => updateGameOnclick(true)}
                    onCancel={() => updateGameOnclick(false)}
                    disabled={updating}
                >
                    <Button type="primary" loading={updating} disabled={updating}>
                        {updating ? `正在更新中... ${progress.toFixed(1)}%` : t('panel.updateGame')}
                    </Button>
                </Popconfirm>
            </Space>
            {updating && (
                <div style={{maxWidth: 460}}>
                    <Progress percent={Math.round(progress)} format={() => `${progress.toFixed(1)}%`} status="active" />
                    {stageText && <div style={{fontSize: 12, opacity: .75}}>{stageText}</div>}
                </div>
            )}
            <Skeleton loading={loading} active>
                        <Tabs
                            defaultActiveKey="1"

                            size={autoChecks.length}
                            items={autoChecks.map((autoCheck, index) => {
                                return {
                                    label: t('setting.autoGameUpdate.tabLabel'),
                                    key: index,
                                    children: <Recovery isGameUpdate isMod key={index} autoCheck={autoCheck}/>,
                                }
                            })}
                        />
            </Skeleton>
        </>
    )
}