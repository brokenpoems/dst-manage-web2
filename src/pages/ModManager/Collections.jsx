import {useEffect, useMemo, useRef, useState} from "react";
import {Button, Card, Col, Drawer, Empty, message, Popconfirm, Progress, Row, Skeleton, Space, Tag, Typography} from "antd";
import {useTranslation} from "react-i18next";
import {
    deleteCollectionRecord,
    getCollectionJobs,
    getCollectionProgress,
    getMyModInfoList,
    getSubscribedCollections,
    subscribeCollectionAsync
} from "../../api/modApi.jsx";
import ModThumbnail from "../Mod/ModThumbnail.jsx";

function getSelectedCluster() {
    const match = document.cookie.match(/(?:^|;\s*)dst_selected_cluster=([^;]*)/);
    return match ? decodeURIComponent(match[1]) : '';
}

function formatTime(ts) {
    if (!ts) return '-';
    const date = new Date(ts * 1000);
    return Number.isNaN(date.getTime()) ? '-' : date.toLocaleString();
}

function modItemStatus(item) {
    switch (item?.status) {
        case 'subscribed': return {label: '已完成', color: 'success', status: 'success'};
        case 'failed': return {label: '失败', color: 'error', status: 'exception'};
        case 'running': return {label: '进行中', color: 'processing', status: 'active'};
        case 'cancelled': return {label: '已取消', color: 'default', status: 'normal'};
        default: return {label: '等待中', color: 'default', status: 'normal'};
    }
}

export default function Collections() {
    const {t} = useTranslation();
    const cluster = getSelectedCluster();
    const [collections, setCollections] = useState([]);
    const [localMods, setLocalMods] = useState([]);
    const [loading, setLoading] = useState(true);
    const [refreshJobs, setRefreshJobs] = useState({});
    const [viewing, setViewing] = useState(null);
    const timersRef = useRef(new Map());

    const localModMap = useMemo(
        () => new Map(localMods.map(mod => [String(mod.modid), mod])),
        [localMods]
    );

    async function loadData() {
        setLoading(true);
        try {
            const [collectionsResp, modsResp, jobsResp] = await Promise.all([
                getSubscribedCollections(cluster),
                getMyModInfoList(cluster),
                getCollectionJobs(cluster).catch(() => null),
            ]);
            if (collectionsResp?.code === 200) {
                setCollections(collectionsResp.data || []);
            } else {
                message.warning(collectionsResp?.msg || '获取合集列表失败');
            }
            if (modsResp?.code === 200) {
                setLocalMods(modsResp.data || []);
            }
            if (jobsResp?.code === 200 && Array.isArray(jobsResp.data)) {
                const activeJobs = jobsResp.data.filter(job => job.status === 'running' && job.collectionId);
                if (activeJobs.length) {
                    setRefreshJobs(prev => {
                        const next = {...prev};
                        activeJobs.forEach(job => {
                            if (next[job.collectionId]?.status === 'running' && next[job.collectionId]?.jobId === job.jobId) {
                                return;
                            }
                            const total = job.total || 0;
                            const done = job.done || 0;
                            next[job.collectionId] = {
                                jobId: job.jobId,
                                status: 'running',
                                total,
                                done,
                                success: job.success || 0,
                                failed: job.failed || 0,
                                currentModId: job.currentModId || '',
                                items: job.items || [],
                                progress: total > 0 ? Math.min(100, Math.round(done * 100 / total)) : 0,
                                message: job.currentModId ? `正在刷新模组：${job.currentModId}` : '正在获取合集信息...',
                            };
                        });
                        return next;
                    });
                    activeJobs.forEach(job => {
                        if (!timersRef.current.has(job.collectionId)) {
                            pollRefreshJob(job.collectionId, job.jobId);
                        }
                    });
                }
            }
        } catch {
            message.warning('获取合集列表失败');
        } finally {
            setLoading(false);
        }
    }

    useEffect(() => {
        loadData();
        const timers = timersRef.current;
        return () => {
            timers.forEach(timer => clearTimeout(timer));
            timers.clear();
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [cluster]);

    function updateRefreshJob(collectionId, patch) {
        setRefreshJobs(prev => ({
            ...prev,
            [collectionId]: {...(prev[collectionId] || {}), ...patch}
        }));
    }

    function stopPolling(collectionId) {
        const timer = timersRef.current.get(collectionId);
        if (timer) {
            clearTimeout(timer);
            timersRef.current.delete(collectionId);
        }
    }

    async function refreshCollection(collectionId) {
        if (refreshJobs[collectionId]?.status === 'running') return;
        stopPolling(collectionId);
        updateRefreshJob(collectionId, {
            status: 'running',
            progress: 0,
            done: 0,
            total: 0,
            success: 0,
            failed: 0,
            items: [],
            message: '正在准备刷新合集...',
        });
        try {
            const resp = await subscribeCollectionAsync(cluster, collectionId);
            if (resp?.code !== 200 || !resp.data?.jobId) {
                message.warning(resp?.msg || '刷新合集失败');
                updateRefreshJob(collectionId, {status: 'error', message: resp?.msg || '刷新合集失败'});
                return;
            }
            const jobId = resp.data.jobId;
            updateRefreshJob(collectionId, {jobId});
            pollRefreshJob(collectionId, jobId);
        } catch (error) {
            const msg = error?.response?.data?.msg || '刷新合集失败';
            message.warning(msg);
            updateRefreshJob(collectionId, {status: 'error', message: msg});
        }
    }

    function pollRefreshJob(collectionId, jobId) {
        const tick = () => {
            getCollectionProgress(jobId).then(resp => {
                if (resp?.code !== 200 || !resp.data) {
                    throw new Error(resp?.msg || '获取刷新进度失败');
                }
                const p = resp.data;
                const total = p.total || 0;
                const done = p.done || 0;
                const percent = total > 0 ? Math.min(100, Math.round(done * 100 / total)) : 0;
                updateRefreshJob(collectionId, {
                    status: p.status,
                    total,
                    done,
                    success: p.success || 0,
                    failed: p.failed || 0,
                    currentModId: p.currentModId || '',
                    items: p.items || [],
                    progress: p.status === 'done' ? 100 : percent,
                    message: p.status === 'done' ? '刷新完成' : (p.currentModId ? `正在刷新模组：${p.currentModId}` : '正在获取合集信息...'),
                });
                if (p.status === 'done') {
                    timersRef.current.delete(collectionId);
                    if (p.failed) {
                        message.warning(`合集刷新完成：成功 ${p.success || 0} 个，失败 ${p.failed} 个`);
                    } else {
                        message.success('合集已刷新');
                    }
                    loadData();
                    return;
                }
                if (p.status === 'error' || p.status === 'cancelled') {
                    timersRef.current.delete(collectionId);
                    if (p.status === 'error') {
                        message.warning(p.error || '刷新合集失败');
                    }
                    return;
                }
                const timer = setTimeout(tick, 600);
                timersRef.current.set(collectionId, timer);
            }).catch(error => {
                timersRef.current.delete(collectionId);
                const msg = error?.response?.data?.msg || error?.message || '获取刷新进度失败';
                message.warning(msg);
                updateRefreshJob(collectionId, {status: 'error', message: msg});
            });
        };
        tick();
    }

    async function removeCollection(collectionId) {
        try {
            const resp = await deleteCollectionRecord(cluster, collectionId);
            if (resp?.code === 200) {
                stopPolling(collectionId);
                setRefreshJobs(prev => {
                    const next = {...prev};
                    delete next[collectionId];
                    return next;
                });
                setCollections(current => current.filter(item => item.collectionId !== collectionId));
                setViewing(current => current?.collectionId === collectionId ? null : current);
                message.success('已删除合集记录（不会删除已下载的模组）');
            } else {
                message.warning(resp?.msg || '删除合集记录失败');
            }
        } catch (error) {
            message.warning(error?.response?.data?.msg || '删除合集记录失败');
        }
    }

    const viewingModIds = Array.isArray(viewing?.modIds) ? viewing.modIds : [];
    const viewingInstalledCount = viewingModIds.filter(id => localModMap.has(String(id))).length;

    return <div>
        <Space style={{marginBottom: 16}} wrap>
            <Button onClick={loadData} loading={loading}>{t('backup.refresh')}</Button>
        </Space>

        {loading && !collections.length
            ? <Skeleton active/>
            : collections.length === 0
                ? <Empty description="暂无合集，请先在「合集订阅」中订阅合集"/>
                : <Row gutter={[16, 16]}>
                    {collections.map(collection => <Col key={collection.collectionId} xs={24} sm={12} xl={8}>
                        <Card size="small">
                            <div style={{display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap'}}>
                                <div style={{fontWeight: 600, wordBreak: 'break-all'}}>
                                    {collection.collectionName || collection.collectionId}
                                </div>
                                <Tag>ID: {collection.collectionId}</Tag>
                            </div>
                            <Typography.Text type="secondary" style={{fontSize: 12, display: 'block', marginTop: 4}}>
                                模组数量：{Array.isArray(collection.modIds) ? collection.modIds.length : 0}
                                {' · '}更新时间：{formatTime(collection.updatedAt)}
                            </Typography.Text>
                            <div style={{marginTop: 10}}>
                                <Space size={8} wrap>
                                    <Button size="small" type="primary" onClick={() => setViewing(collection)}>
                                        查看模组
                                    </Button>
                                    <Button
                                        size="small"
                                        loading={refreshJobs[collection.collectionId]?.status === 'running'}
                                        onClick={() => refreshCollection(collection.collectionId)}
                                    >
                                        刷新合集
                                    </Button>
                                    <Popconfirm
                                        title="确认删除该合集记录？"
                                        description="仅删除合集记录，不会删除已下载的本地模组"
                                        onConfirm={() => removeCollection(collection.collectionId)}
                                    >
                                        <Button size="small" danger>{t('mod.delete')}</Button>
                                    </Popconfirm>
                                </Space>
                            </div>
                            {refreshJobs[collection.collectionId] && (() => {
                                const job = refreshJobs[collection.collectionId];
                                const items = Array.isArray(job.items) ? job.items : [];
                                const progressStatus = job.status === 'error'
                                    ? 'exception'
                                    : job.status === 'done'
                                        ? (job.failed ? 'exception' : 'success')
                                        : 'active';
                                return <div style={{
                                    marginTop: 12,
                                    paddingTop: 10,
                                    borderTop: '1px solid rgba(128, 128, 128, 0.18)'
                                }}>
                                    <div style={{display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap', marginBottom: 4}}>
                                        <Typography.Text style={{fontSize: 12}}>
                                            {job.message || '正在刷新合集...'}
                                        </Typography.Text>
                                        <Typography.Text type="secondary" style={{fontSize: 12}}>
                                            已完成 {job.done || 0} / {job.total || 0}
                                            {' · '}成功 {job.success || 0}
                                            {' · '}失败 {job.failed || 0}
                                        </Typography.Text>
                                    </div>
                                    <Progress percent={Math.round(job.progress || 0)} size="small" status={progressStatus}/>
                                    {items.length > 0 && <div style={{
                                        maxHeight: 180,
                                        overflowY: 'auto',
                                        display: 'flex',
                                        flexDirection: 'column',
                                        gap: 6,
                                        marginTop: 8
                                    }}>
                                        {items.map(item => {
                                            const st = modItemStatus(item);
                                            const pct = (item.status === 'subscribed' || item.status === 'failed')
                                                ? 100
                                                : Math.round(item.progress || 0);
                                            return <div key={item.modid} style={{fontSize: 12}}>
                                                <div style={{display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'center'}}>
                                                    <span style={{
                                                        minWidth: 0,
                                                        overflow: 'hidden',
                                                        textOverflow: 'ellipsis',
                                                        whiteSpace: 'nowrap'
                                                    }}>
                                                        {item.name || item.modid}
                                                    </span>
                                                    <Tag color={st.color} style={{marginInlineEnd: 0}}>{st.label}</Tag>
                                                </div>
                                                <Progress percent={pct} size="small" status={st.status} showInfo={false}/>
                                                {item.message && item.status === 'running' &&
                                                    <Typography.Text type="secondary" style={{fontSize: 11}}>
                                                        {item.message}
                                                    </Typography.Text>}
                                                {item.error &&
                                                    <Typography.Text type="danger" style={{fontSize: 11}}>
                                                        {item.error}
                                                    </Typography.Text>}
                                            </div>;
                                        })}
                                    </div>}
                                </div>;
                            })()}
                        </Card>
                    </Col>)}
                </Row>}

        <Drawer
            title={`${viewing?.collectionName || viewing?.collectionId || ''} 模组列表`}
            open={!!viewing}
            onClose={() => setViewing(null)}
            width={720}
            destroyOnClose
        >
            {viewing && <>
                <div style={{marginBottom: 12, display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center'}}>
                    <Typography.Text type="secondary">
                        合集 ID：{viewing.collectionId} · 共 {viewingModIds.length} 个模组，本地已安装 {viewingInstalledCount} 个
                    </Typography.Text>
                    <a target="_blank" rel="noreferrer"
                       href={`https://steamcommunity.com/sharedfiles/filedetails/?id=${encodeURIComponent(viewing.collectionId)}`}>
                        查看 Steam 合集
                    </a>
                </div>
                <div style={{display: 'flex', flexDirection: 'column', gap: 8}}>
                    {viewingModIds.map(modid => {
                        const local = localModMap.get(String(modid));
                        return <div key={modid} style={{
                            display: 'flex', alignItems: 'center', gap: 12,
                            padding: '8px 10px', border: '1px solid rgba(128,128,128,0.18)', borderRadius: 6
                        }}>
                            <ModThumbnail src={local?.img}/>
                            <div style={{minWidth: 0, flex: 1}}>
                                <div style={{fontWeight: 600, wordBreak: 'break-all'}}>
                                    {local?.name || modid}
                                </div>
                                <Typography.Text type="secondary" style={{fontSize: 12}}>
                                    ID: <a target="_blank" rel="noreferrer"
                                           href={`https://steamcommunity.com/sharedfiles/filedetails/?id=${encodeURIComponent(modid)}`}>
                                        {modid}
                                    </a>
                                </Typography.Text>
                            </div>
                            {local
                                ? <Tag color="green">已安装</Tag>
                                : <Tag>未安装</Tag>}
                        </div>;
                    })}
                </div>
            </>}
        </Drawer>
    </div>;
}
