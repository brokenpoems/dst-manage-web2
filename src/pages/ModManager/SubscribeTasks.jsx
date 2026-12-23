import {useEffect, useMemo, useState} from "react";
import {Button, Card, Empty, message, Pagination, Popconfirm, Progress, Space, Tag, Tooltip, Typography} from "antd";
import {CaretRightOutlined} from "@ant-design/icons";
import {
    cancelCollectionSubscribe,
    cancelModSubscribe,
    deleteCollectionSubscribeTask,
    deleteModSubscribeTask,
    getCollectionJobs,
    getModSubscribeJobs
} from "../../api/modApi.jsx";
import {deleteAutoModUpdateTaskApi, getAutoModUpdateTasksApi} from "../../api/autoCheckApi.jsx";

function getSelectedCluster() {
    const match = document.cookie.match(/(?:^|;\s*)dst_selected_cluster=([^;]*)/);
    return match ? decodeURIComponent(match[1]) : '';
}

function formatTime(ts) {
    if (!ts) return '-';
    const value = Number(ts);
    const date = new Date(value < 1e12 ? value * 1000 : value);
    return Number.isNaN(date.getTime()) ? '-' : date.toLocaleString();
}

function statusMeta(status) {
    switch (status) {
        case 'done':
        case 'subscribed':
            return {label: '已完成', color: 'success'};
        case 'running':
        case 'subscribing':
            return {label: '进行中', color: 'processing'};
        case 'error':
        case 'failed':
            return {label: '失败', color: 'error'};
        case 'cancelled':
            return {label: '已取消', color: 'default'};
        default:
            return {label: status || '等待中', color: 'default'};
    }
}

function itemStatusMeta(status) {
    switch (status) {
        case 'subscribed':
            return {label: '已完成', color: 'success', progressStatus: 'success'};
        case 'failed':
            return {label: '失败', color: 'error', progressStatus: 'exception'};
        case 'running':
            return {label: '进行中', color: 'processing', progressStatus: 'active'};
        case 'cancelled':
            return {label: '已取消', color: 'default', progressStatus: 'normal'};
        default:
            return {label: '等待中', color: 'default', progressStatus: 'normal'};
    }
}

function ItemList({items, showProgress = false}) {
    if (!items || !items.length) return null;
    return <div style={{
        marginTop: 10,
        maxHeight: 220,
        overflowY: 'auto',
        display: 'flex',
        flexDirection: 'column',
        gap: 8
    }}>
        {items.map((item, index) => {
            const st = itemStatusMeta(item.status);
            const pct = (item.status === 'subscribed' || item.status === 'failed')
                ? 100
                : Math.round(item.progress || 0);
            const modid = item.modid || item.modId || '-';
            return <div key={`${modid}-${index}`} style={{
                border: '1px solid rgba(128,128,128,0.18)',
                borderRadius: 6,
                padding: '8px 10px'
            }}>
                <div style={{display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'center'}}>
                    <span style={{fontWeight: 500, wordBreak: 'break-all'}}>
                        {item.name || item.modid || item.modId || '-'}
                    </span>
                    <Tag color={st.color} style={{marginInlineEnd: 0}}>{st.label}</Tag>
                </div>
                {modid !== '-' && <Typography.Text type="secondary" style={{fontSize: 12, display: 'block'}}>
                    模组 ID：{modid}
                    {item.message ? ` · ${item.message}` : ''}
                </Typography.Text>}
                {showProgress && <Progress percent={pct} size="small" status={st.progressStatus} showInfo={false}/>}
                {item.error && <Typography.Text type="danger" style={{fontSize: 12, display: 'block'}}>
                    {item.error}
                </Typography.Text>}
            </div>;
        })}
    </div>;
}

export default function SubscribeTasks() {
    const cluster = getSelectedCluster();
    const [modJobs, setModJobs] = useState([]);
    const [collectionJobs, setCollectionJobs] = useState([]);
    const [autoTasks, setAutoTasks] = useState([]);
    const [loading, setLoading] = useState(true);
    const [cancelling, setCancelling] = useState('');
    const [deletingKey, setDeletingKey] = useState('');
    const [expandedKeys, setExpandedKeys] = useState({});
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(10);

    async function loadTasks(silent = false) {
        if (!silent) setLoading(true);
        try {
            const [modResp, collectionResp, autoResp] = await Promise.all([
                getModSubscribeJobs(cluster).catch(() => null),
                getCollectionJobs(cluster).catch(() => null),
                getAutoModUpdateTasksApi(cluster).catch(() => null),
            ]);
            if (modResp?.code === 200) setModJobs(modResp.data || []);
            if (collectionResp?.code === 200) setCollectionJobs(collectionResp.data || []);
            if (autoResp?.code === 200) setAutoTasks(autoResp.data || []);
        } finally {
            if (!silent) setLoading(false);
        }
    }

    useEffect(() => {
        loadTasks();
        const timer = setInterval(() => loadTasks(true), 1500);
        return () => clearInterval(timer);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [cluster]);

    const tasks = useMemo(() => {
        const list = [];
        modJobs.forEach(job => list.push({
            key: `mod-${job.jobId}`,
            type: '模组订阅',
            title: `模组订阅：${job.name || job.modid || '-'}`,
            status: job.status,
            createdAt: job.createdAt,
            sortTs: job.createdAt || 0,
            modjob: job,
        }));
        collectionJobs.forEach(job => list.push({
            key: `collection-${job.jobId}`,
            type: '合集订阅',
            title: `合集订阅：${job.collectionName || job.collectionId || '-'}`,
            status: job.status,
            createdAt: job.createdAt,
            sortTs: job.createdAt || 0,
            collectionjob: job,
        }));
        autoTasks.forEach(task => list.push({
            key: `auto-${task.jobId}`,
            type: '自动mod更新',
            title: '自动mod更新',
            status: task.status,
            createdAt: task.createdAt,
            sortTs: task.createdAt || 0,
            autotask: task,
        }));
        return list.sort((a, b) => {
            const aRunning = a.status === 'running';
            const bRunning = b.status === 'running';
            if (aRunning !== bRunning) return aRunning ? -1 : 1;
            return b.sortTs - a.sortTs;
        });
    }, [modJobs, collectionJobs, autoTasks]);

    function toggleExpand(key) {
        setExpandedKeys(prev => ({...prev, [key]: !prev[key]}));
    }

    async function handleDeleteTask(task) {
        const jobId = task.modjob?.jobId || task.collectionjob?.jobId || task.autotask?.jobId;
        if (!jobId) return;
        setDeletingKey(task.key);
        try {
            let resp;
            if (task.modjob) {
                resp = await deleteModSubscribeTask(jobId);
            } else if (task.collectionjob) {
                resp = await deleteCollectionSubscribeTask(jobId);
            } else {
                resp = await deleteAutoModUpdateTaskApi(cluster, jobId);
            }
            if (resp?.code !== 200) {
                message.warning(resp?.msg || '删除任务失败');
                return;
            }
            message.success(task.status === 'running' ? '已终止订阅并删除任务' : '已删除任务');
            loadTasks(true);
        } catch (error) {
            message.warning(error?.response?.data?.msg || error?.message || '删除任务失败');
        } finally {
            setDeletingKey('');
        }
    }

    function renderTaskActions(task, jobStatus, cancelNode, collapsible = true) {
        const expanded = !!expandedKeys[task.key];
        const running = jobStatus === 'running';
        return <Space size={8}>
            <Typography.Text type="secondary" style={{fontSize: 12}}>{formatTime(task.createdAt)}</Typography.Text>
            {collapsible && <Tooltip title={expanded ? '折叠' : '展开'}>
                <Button
                    size="small"
                    type="text"
                    icon={<CaretRightOutlined rotate={expanded ? 90 : 0}/>}
                    aria-label={expanded ? '折叠' : '展开'}
                    onClick={() => toggleExpand(task.key)}
                />
            </Tooltip>}
            {cancelNode}
            <Popconfirm
                title={running ? '删除任务并终止订阅？' : '确认删除任务？'}
                description={running
                    ? '删除后将终止正在进行的订阅，已完成的订阅和已下载的模组不会被删除'
                    : '只删除任务卡片，不会删除已完成的订阅或模组'}
                onConfirm={() => handleDeleteTask(task)}
            >
                <Button size="small" danger loading={deletingKey === task.key}>删除</Button>
            </Popconfirm>
        </Space>;
    }

    async function handleCancelMod(job) {
        if (!job?.jobId) return;
        setCancelling(job.jobId);
        try {
            const resp = await cancelModSubscribe(job.jobId);
            if (resp?.code !== 200) {
                message.warning(resp?.msg || '取消订阅失败');
            } else {
                message.success('已取消订阅');
                loadTasks(true);
            }
        } catch (error) {
            message.warning(error?.response?.data?.msg || '取消订阅失败');
        } finally {
            setCancelling('');
        }
    }

    async function handleCancelCollection(job) {
        if (!job?.jobId) return;
        setCancelling(job.jobId);
        try {
            const resp = await cancelCollectionSubscribe(job.jobId);
            if (resp?.code !== 200) {
                message.warning(resp?.msg || '取消订阅失败');
            } else {
                message.success('已取消订阅');
                loadTasks(true);
            }
        } catch (error) {
            message.warning(error?.response?.data?.msg || '取消订阅失败');
        } finally {
            setCancelling('');
        }
    }

    function renderTask(task) {
        const meta = statusMeta(task.status);
        if (task.modjob) {
            const job = task.modjob;
            return <Card key={task.key} size="small">
                <div style={{display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'center', flexWrap: 'wrap', marginBottom: 8}}>
                    <Space size={8} wrap>
                        <Tag color="blue">{task.type}</Tag>
                        <span style={{fontWeight: 600}}>{task.title}</span>
                        <Tag color={meta.color} style={{marginInlineEnd: 0}}>{meta.label}</Tag>
                    </Space>
                    {renderTaskActions(task, job.status, job.status === 'running' && <Button
                        size="small"
                        danger
                        loading={cancelling === job.jobId}
                        onClick={() => handleCancelMod(job)}
                    >取消订阅</Button>, false)}
                </div>
                <Progress
                    percent={Math.round(job.progress || 0)}
                    status={job.status === 'error' ? 'exception' : job.status === 'done' ? 'success' : job.status === 'cancelled' ? 'normal' : 'active'}
                />
                <Typography.Text type="secondary" style={{fontSize: 12}}>
                    模组 ID：{job.modid || '-'}
                    {job.message ? ` · ${job.message}` : ''}
                    {job.error ? ` · ${job.error}` : ''}
                </Typography.Text>
            </Card>;
        }
        if (task.collectionjob) {
            const job = task.collectionjob;
            const total = job.total || 0;
            const done = job.done || 0;
            const percent = total > 0 ? Math.min(100, Math.round(done * 100 / total)) : 0;
            return <Card key={task.key} size="small">
                <div style={{display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'center', flexWrap: 'wrap', marginBottom: 8}}>
                    <Space size={8} wrap>
                        <Tag color="purple">{task.type}</Tag>
                        <span style={{fontWeight: 600}}>{task.title}</span>
                        <Tag color={meta.color} style={{marginInlineEnd: 0}}>{meta.label}</Tag>
                    </Space>
                    {renderTaskActions(task, job.status, job.status === 'running' && <Button
                        size="small"
                        danger
                        loading={cancelling === job.jobId}
                        onClick={() => handleCancelCollection(job)}
                    >取消订阅</Button>)}
                </div>
                <Progress
                    percent={percent}
                    status={job.status === 'error' ? 'exception' : job.status === 'done' ? (job.failed ? 'exception' : 'success') : 'active'}
                />
                <Typography.Text type="secondary" style={{fontSize: 12, display: 'block'}}>
                    合集 ID：{job.collectionId || '-'}
                    {' · '}已完成 {done} / {total}
                    {' · '}成功 {job.success || 0}
                    {' · '}失败 {job.failed || 0}
                    {job.currentModId ? ` · 正在订阅模组：${job.currentModId}` : ''}
                    {job.error ? ` · ${job.error}` : ''}
                </Typography.Text>
                {expandedKeys[task.key] && <ItemList items={job.items} showProgress/>}
            </Card>;
        }
        if (task.autotask) {
            const job = task.autotask;
            const total = job.total || 0;
            const done = job.done || 0;
            const percent = job.status === 'done' ? 100 : (total > 0 ? Math.min(100, Math.round(done * 100 / total)) : 0);
            return <Card key={task.key} size="small">
                <div style={{display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'center', flexWrap: 'wrap', marginBottom: 8}}>
                    <Space size={8} wrap>
                        <Tag color="orange">{task.type}</Tag>
                        <span style={{fontWeight: 600}}>{task.title}</span>
                        <Tag color={meta.color} style={{marginInlineEnd: 0}}>{meta.label}</Tag>
                    </Space>
                    {renderTaskActions(task, job.status, null)}
                </div>
                <Progress
                    percent={percent}
                    status={job.status === 'error' ? 'exception' : job.status === 'done' ? (job.failed ? 'exception' : 'success') : 'active'}
                />
                {expandedKeys[task.key] && <>
                    <Typography.Text type="secondary" style={{fontSize: 12, display: 'block'}}>
                        {job.message || '正在检查本地已订阅模组更新...'}
                        {total > 0 ? ` · 已完成 ${done} / ${total}` : ''}
                        {total > 0 ? ` · 成功 ${job.success || 0} · 失败 ${job.failed || 0}` : ''}
                        {job.error ? ` · ${job.error}` : ''}
                    </Typography.Text>
                    <ItemList items={job.items}/>
                </>}
            </Card>;
        }
        return null;
    }

    const totalPages = Math.max(1, Math.ceil(tasks.length / pageSize));
    const effectivePage = Math.min(page, totalPages);
    const pagedTasks = tasks.slice((effectivePage - 1) * pageSize, effectivePage * pageSize);

    return <div>
        <Space style={{marginBottom: 16}}>
            <Button onClick={() => loadTasks()} loading={loading}>刷新</Button>
            <Typography.Text type="secondary" style={{fontSize: 12}}>
                展示正在进行的模组订阅、合集订阅和自动mod更新任务，每 1.5 秒自动刷新。
            </Typography.Text>
        </Space>
        {tasks.length === 0
            ? <Empty description="暂无订阅任务"/>
            : <>
                <div style={{display: 'flex', flexDirection: 'column', gap: 12}}>
                    {pagedTasks.map(renderTask)}
                </div>
                <div style={{display: 'flex', justifyContent: 'flex-end', marginTop: 16}}>
                    <Pagination
                        current={effectivePage}
                        pageSize={pageSize}
                        total={tasks.length}
                        showSizeChanger
                        pageSizeOptions={['5', '10', '20', '50']}
                        showTotal={(total) => `共 ${total} 个任务`}
                        onChange={(nextPage, nextPageSize) => {
                            if (nextPageSize !== pageSize) {
                                setPageSize(nextPageSize);
                                setPage(1);
                            } else {
                                setPage(nextPage);
                            }
                        }}
                    />
                </div>
            </>}
    </div>;
}
