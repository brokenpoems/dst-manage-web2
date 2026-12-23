/* eslint-disable react/prop-types */
import {useEffect, useRef, useState} from 'react';
import {Row, Col, Card, Input, Pagination, Button, message, Empty, Spin, Progress, Tooltip} from 'antd';
import {CloseOutlined, StarFilled} from '@ant-design/icons';
import {useParams} from "react-router-dom";
import {useTranslation} from "react-i18next";

import {getModInfoAsync, getModSubscribeProgress, cancelModSubscribe, searchMod} from '../../../api/modApi.jsx';
import {format} from "../../../utils/dateUtils";
import {fShortenNumber} from "../../../utils/formatNumber";


const {Search} = Input;
const {Meta} = Card;

const ModCard2 = ({modinfo, author, addModList, subscribe}) => {

    const { t } = useTranslation()

    const [loading, setLoading] = useState(false)
    const workshopUrl = `https://steamcommunity.com/sharedfiles/filedetails/?id=${modinfo.id}`
    const openWorkshop = () => window.open(workshopUrl, '_blank', 'noopener,noreferrer')
    const favoriteCount = modinfo?.vote?.num ?? modinfo?.favorited ?? modinfo?.favorite ?? 0

    return (
        <Card
            key={modinfo.id}
            hoverable
            onClick={openWorkshop}
            style={{
                width: '100%',
                height: '100%',
                display: 'flex',
                flexDirection: 'column',
                cursor: 'pointer',
            }}
            cover={<div style={{padding: '12px 12px 0 12px'}}>
                <a
                    target={'_blank'}
                    href={workshopUrl}
                    rel="noreferrer"
                    onClick={(event) => event.stopPropagation()}>
                    <img alt="" loading="lazy" decoding="async" style={{
                        height: 160,
                        objectFit: 'cover',
                        width: '100%'
                    }} src={modinfo.img} onError={(e) => {
                        e.target.src = 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="160" height="160"%3E%3Crect fill="%23f0f0f0" width="160" height="160"/%3E%3Ctext x="50%25" y="50%25" text-anchor="middle" fill="%23999"%3ENo Image%3C/text%3E%3C/svg%3E';
                    }}/>
                </a>
            </div>}
        >
            <Meta
                title={<div style={{
                    fontSize: '14px',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                }}>{modinfo.name}</div>}
                style={{marginBottom: 8}}
            />

            {typeof author === 'string' && author.trim() && <div style={{
                fontSize: '12px',
                color: '#999',
                marginBottom: 4,
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
            }}>
                {t('mod.author')}: {author}
            </div>}

            {modinfo.vote && (
                <div style={{
                    fontSize: '12px',
                    color: '#999',
                    marginBottom: 4,
                }}>
                    <StarFilled style={{color: '#faad14', marginRight: 4, fontSize: '10px'}}/>
                    {modinfo.vote.star} <span style={{marginLeft: 4}}>({fShortenNumber(modinfo.vote.num)})</span>
                </div>
            )}

            <div style={{
                fontSize: '12px',
                color: '#999',
                marginBottom: 4,
            }}>
                {t('mod.subscriptions')}: {fShortenNumber(modinfo.sub)}
            </div>

            <div style={{
                fontSize: '12px',
                color: '#999',
                marginBottom: 4,
            }}>
                ⭐ {t('mod.favorites')}: {fShortenNumber(favoriteCount)}
            </div>

            <div style={{
                fontSize: '12px',
                color: '#999',
                marginBottom: 12,
            }}>
                {format(modinfo.time * 1000)}
            </div>

            <div style={{marginTop: 'auto'}}>
                <Button
                    loading={loading}
                    type="primary"
                    size={'small'}
                    block
                    onClick={(event) => {
                        event.stopPropagation()
                        subscribe(modinfo.id, modinfo.name, addModList, setLoading)
                    }}
                >
                    {t('mod.subscribe')}
                </Button>
            </div>
        </Card>
    )
}

export default ({addModList, authors}) => {

    const { t } = useTranslation()
    const { i18n } = useTranslation();
    const lang = i18n.language;

    const [modList, setModList] = useState([])
    const [pageSize, setPageSize] = useState(20)
    const [page, setPage] = useState(1)
    const [total, setTotal] = useState(0)
    const [text, setText] = useState("")
    const [searching, setSearching] = useState(false)
    const [subscribeJobs, setSubscribeJobs] = useState([])
    const closedKeysRef = useRef(new Set())

    const [messageApi, contextHolder] = message.useMessage();
    const params = useParams()
    const cluster = params.cluster || decodeURIComponent(document.cookie.match(/(?:^|;\s*)dst_selected_cluster=([^;]*)/)?.[1] || '')

    useEffect(() => {
        updateModList("", page, pageSize)
    }, [])

    const updateJobByKey = (key, patch) => {
        setSubscribeJobs(prev => {
            if (closedKeysRef.current.has(key)) return prev
            return prev.map(job => {
                if (job.key !== key) return job
                if (job.status === 'cancelled' && patch.status && patch.status !== 'cancelled') return job
                return {...job, ...patch}
            })
        })
    }

    const closeJob = (job) => {
        closedKeysRef.current.add(job.key)
        if (job.status === 'running' && job.jobId) {
            cancelModSubscribe(job.jobId).catch(() => {})
        }
        setSubscribeJobs(prev => prev.filter(item => item.key !== job.key))
    }

    const cancelJob = (job) => {
        if (!job?.jobId || job.cancelling || job.status !== 'running') return
        updateJobByKey(job.key, {cancelling: true})
        cancelModSubscribe(job.jobId).then(resp => {
            if (resp?.code !== 200) {
                message.warning(resp?.msg || '取消订阅失败')
                updateJobByKey(job.key, {cancelling: false})
                return
            }
            updateJobByKey(job.key, {status: 'cancelled', cancelling: false, message: '订阅已取消'})
        }).catch(error => {
            message.warning(error.response?.data?.msg || '取消订阅失败')
            updateJobByKey(job.key, {cancelling: false})
        })
    }

    const subscribe = (modId, modName, addModList, setLoading) => {
        const jobKey = `${modId}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
        setLoading(true)
        setSubscribeJobs(prev => [{
            key: jobKey,
            modid: String(modId),
            modName,
            name: modName,
            status: 'running',
            stage: 'info',
            message: '正在准备订阅...',
            progress: 0,
        }, ...prev])
        const updateJob = (patch) => {
            updateJobByKey(jobKey, patch)
        }
        const isClosed = () => closedKeysRef.current.has(jobKey)
        const finishError = (msg) => {
            const text = msg || t('mod.subscribe.error')
            if (!isClosed()) {
                message.warning(text)
                updateJob({status: 'error', message: text})
            }
            setLoading(false)
        }
        const finishCancelled = (msg) => {
            if (!isClosed()) {
                message.info(msg || '已取消订阅')
                updateJob({status: 'cancelled', message: '订阅已取消', cancelling: false})
            }
            setLoading(false)
        }
        const applyResult = (data) => {
            if (!data?.modid || data.modid !== String(modId)) {
                finishError(t('mod.subscribe.error'))
                return
            }
            addModList(current => {
                const existing = current.find(item => item.modid === data.modid)
                const subscribed = {...data, installed: true, enable: existing?.enable}
                return existing
                    ? current.map(item => item === existing ? subscribed : item)
                    : [...current, subscribed]
            })
            if (!isClosed()) {
                message.success(`${t('mod.subscribe.ok')} ${modName}`)
            }
            setLoading(false)
        }
        getModInfoAsync(lang, cluster, modId).then(data => {
            if (data?.code !== 200 || !data.data?.jobId) {
                finishError(data?.msg || t('mod.subscribe.error'))
                return
            }
            const jobId = data.data.jobId
            if (isClosed()) {
                cancelModSubscribe(jobId).catch(() => {})
                setLoading(false)
                return
            }
            updateJob({jobId})
            const poll = () => {
                getModSubscribeProgress(jobId).then(resp => {
                    if (resp?.code !== 200 || !resp.data) {
                        finishError(resp?.msg || t('mod.subscribe.error'))
                        return
                    }
                    const p = resp.data
                    updateJob({
                        ...p,
                        modid: p.modid || String(modId),
                        modName: p.name || modName,
                    })
                    if (p.status === 'done') {
                        applyResult(p.result)
                        return
                    }
                    if (p.status === 'cancelled') {
                        finishCancelled(p.message)
                        return
                    }
                    if (p.status === 'error') {
                        finishError(p.error || t('mod.subscribe.error'))
                        return
                    }
                    setTimeout(poll, 500)
                }).catch(error => {
                    finishError(error.response?.data?.msg || t('mod.subscribe.error'))
                })
            }
            poll()
        }).catch(error => {
            finishError(error.response?.data?.msg || t('mod.subscribe.error'))
        })
    }

    const updateModList = (text, page, pageSize) => {
        setSearching(true)
        searchMod(lang, cluster, text, page, pageSize).then(data => {
            setModList(data.data.data)
            setPage(data.data.page)
            setPageSize(data.data.size)
            setTotal(data.data.total)
        }).catch(error => {
            console.log(error)
        }).finally(() => {
            setSearching(false)
        })
    }

    const onSearch = (text) => {
        setText(text)
        updateModList(text, 1, pageSize)
    }

    const onShowSizeChange = (current, pageSize) => {
        setPageSize(pageSize)
        updateModList(text, current, pageSize)
    }

    const onChange = (page) => {
        updateModList(text, page, pageSize)
    }

    return (
        <>
            {contextHolder}

            <Search
                placeholder={t('mod.search.placeholder')}
                allowClear
                enterButton
                // size="large"
                loading={searching}
                onSearch={onSearch}
                style={{
                    // width: '300px',
                    marginBottom: '24px',
                }}
            />

            {subscribeJobs.length > 0 && <div style={{display: 'flex', flexDirection: 'column', gap: 12, marginBottom: 16}}>
                {subscribeJobs.map(job => <Card key={job.key} size="small">
                    <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginBottom: 8}}>
                        <div style={{fontWeight: 600}}>
                            模组订阅：{job.modName || job.name || job.modid}
                        </div>
                        <div style={{display: 'flex', alignItems: 'center', gap: 8}}>
                            {job.status === 'error'
                                ? <span style={{color: '#ff4d4f'}}>订阅失败</span>
                                : job.status === 'done'
                                    ? <span style={{color: '#52c41a'}}>订阅完成</span>
                                    : job.status === 'cancelled'
                                        ? <span style={{color: '#faad14'}}>已取消</span>
                                        : <span>正在处理中...</span>}
                            {job.status === 'running' && job.jobId && (
                                <Button size="small" danger loading={job.cancelling} onClick={() => cancelJob(job)}>
                                    取消订阅
                                </Button>
                            )}
                            <Tooltip title={job.status === 'running' ? '关闭卡片并取消订阅' : '关闭卡片'}>
                                <Button
                                    size="small"
                                    type="text"
                                    icon={<CloseOutlined/>}
                                    onClick={() => closeJob(job)}
                                />
                            </Tooltip>
                        </div>
                    </div>
                    <Progress
                        percent={Math.round(job.progress || 0)}
                        status={job.status === 'error' ? 'exception' : job.status === 'done' ? 'success' : job.status === 'cancelled' ? 'normal' : 'active'}
                    />
                    <div style={{fontSize: 12, opacity: 0.65}}>
                        模组 ID：{job.modid || '-'}
                        {job.message ? ` · ${job.message}` : ''}
                    </div>
                </Card>)}
            </div>}

            <Spin spinning={searching}>
                {modList.length === 0 && !searching ? (
                    <Empty
                        description={t('mod.empty')}
                        style={{marginTop: '100px'}}
                    />
                ) : (
                    <>
                        <Row gutter={[16, 16]}>
                            {modList.map(modinfo => (
                                <Col key={modinfo.id} xs={24} sm={8} md={8} lg={4} xl={4}>
                                    <ModCard2 modinfo={modinfo} author={authors?.get(String(modinfo.id)) || modinfo.author}
                                              addModList={addModList} subscribe={subscribe}/>
                                </Col>
                            ))}
                        </Row>

                        {modList.length > 0 && (
                            <Pagination
                                onShowSizeChange={onShowSizeChange}
                                current={page}
                                pageSize={pageSize}
                                pageSizeOptions={['10', '20', '50', '100']}
                                showSizeChanger
                                showQuickJumper
                                onChange={onChange}
                                total={total}
                                style={{marginTop: '32px', marginBottom: '24px'}}
                            />
                        )}
                    </>
                )}
            </Spin>
        </>
    );
};
