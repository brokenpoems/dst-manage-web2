import {Button, Select, Space, Spin, Typography} from "antd";
import {DownloadOutlined} from '@ant-design/icons';
import React, {useEffect, useMemo, useState} from "react";
import {useParams} from "react-router-dom";
import {useTranslation} from "react-i18next";

import LogView from "./LogView.jsx";
import {useLevelsStore} from "../../../store/useLevelsStore.tsx";
import {ProCard} from "@ant-design/pro-components";

export default () => {
    const {t} = useTranslation()
    const {cluster} = useParams()
    const levels = useLevelsStore((state) => state.levels)

    const notHasLevels = levels === undefined || levels === null || levels.length === 0
    const defaultLevelName = useMemo(() => {
        if (notHasLevels) return ""
        return (levels.find(level => level.status)?.key) || levels[0].key
    }, [levels, notHasLevels])
    const [currentLevelName, setCurrentLevelName] = useState(defaultLevelName)
    const currentLevel = useMemo(() => levels.find(level => level.key === currentLevelName), [levels, currentLevelName])
    const processElapsed = currentLevel?.Ps?.elapsed || currentLevel?.ps?.elapsed

    // 当 levels 加载完成后，默认选择正在运行的世界，否则选择第一个世界
    useEffect(() => {
        if (!currentLevelName && defaultLevelName) {
            setCurrentLevelName(defaultLevelName)
        }
    }, [currentLevelName, defaultLevelName])

    return <>
        <Spin spinning={false}>
            <ProCard
                title={t('panel.serverLog')}
                extra={<Space>
                    <Select
                        style={{
                            width: 120,
                        }}
                        onChange={setCurrentLevelName}
                        value={currentLevelName}
                        options={levels.map(level => {
                            return {
                                value: level.key,
                                label: level.levelName,
                            }
                        })}
                    />
                    <Button style={{float: "right"}}
                            onClick={() => {
                                window.location.href = `/api/game/level/server/download?fileName=server_log.txt&clusterName=${cluster || ""}&levelName=${currentLevelName}`
                            }}
                            icon={<DownloadOutlined/>}
                            type={'primary'}
                    >
                        {t('panel.download.log')}
                    </Button>
                </Space>}
            >
                <Typography.Text type="secondary" style={{display: 'block', marginBottom: 12}}>
                    {t('panel.serverLog.timeExplanation', {elapsed: processElapsed || t('panel.serverLog.notRunning')})}
                </Typography.Text>
                {currentLevelName && <LogView key={JSON.stringify([cluster, currentLevelName])}
                    clusterName={cluster || ''} levelName={currentLevelName}/>}
            </ProCard>
        </Spin>
    </>
}
