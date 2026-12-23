import React, {useCallback, useEffect, useRef, useState} from 'react';
import {Button, Card, Empty, message, Modal, Popconfirm, Space, Switch, Table, Tag, Typography} from 'antd';
import {ReloadOutlined} from '@ant-design/icons';
import {http} from '../../../utils/http';

function formatStartTime(seconds) {
    if (!seconds) return '-';
    return new Date(seconds * 1000).toLocaleString();
}

function formatMemory(kb) {
    const value = Number(kb);
    if (!Number.isFinite(value) || value <= 0) return '-';
    if (value >= 1024 * 1024) {
        return `${(value / 1024 / 1024).toFixed(2)} GB`;
    }
    return `${(value / 1024).toFixed(1)} MB`;
}

function rowKeyOf(record) {
    return `${record.cluster}-${record.level}`;
}

export default function RunningWorlds() {
    const [list, setList] = useState([]);
    const [loading, setLoading] = useState(false);
    const [auto, setAuto] = useState(true);
    const [updatedAt, setUpdatedAt] = useState('');
    const [acting, setActing] = useState('');
    const [commandModal, setCommandModal] = useState({open: false, title: '', command: ''});
    const loadingRef = useRef(false);

    const load = useCallback(async () => {
        if (loadingRef.current) return;
        loadingRef.current = true;
        setLoading(true);
        try {
            const response = await http.get('/api/game/running/worlds');
            const resp = response.data;
            if (resp?.code === 200) {
                setList(resp.data || []);
                setUpdatedAt(new Date().toLocaleTimeString());
            } else {
                message.warning(resp?.msg || '获取运行中的世界失败');
            }
        } catch (error) {
            message.warning(error.response?.data?.msg || '获取运行中的世界失败');
        } finally {
            loadingRef.current = false;
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        void load();
    }, [load]);

    useEffect(() => {
        if (!auto) return;
        const timer = setInterval(() => void load(), 3000);
        return () => clearInterval(timer);
    }, [auto, load]);

    const runAction = async (record, action) => {
        const key = `${rowKeyOf(record)}-${action}`;
        setActing(key);
        try {
            const url = action === 'restart'
                ? '/api/game/8level/restart'
                : '/api/game/8level/stop';
            const response = await http.get(url, {
                params: {levelName: record.level},
                headers: {'Cluster': record.cluster},
                timeout: 1000 * 60 * 3,
            });
            const resp = response.data;
            if (resp?.code === 200) {
                message.success(action === 'restart' ? '重启成功' : '停止成功');
                await load();
            } else {
                message.warning(resp?.msg || (action === 'restart' ? '重启失败' : '停止失败'));
            }
        } catch (error) {
            message.warning(error.response?.data?.msg || (action === 'restart' ? '重启失败' : '停止失败'));
        } finally {
            setActing('');
        }
    };

    const viewCommand = async (record) => {
        const key = `${rowKeyOf(record)}-command`;
        setActing(key);
        try {
            const response = await http.get('/api/game/8level/start/command', {
                params: {levelName: record.level},
                headers: {'Cluster': record.cluster},
            });
            const resp = response.data;
            if (resp?.code !== 200) {
                message.warning(resp?.msg || '获取启动命令失败');
                return;
            }
            const items = resp.data || [];
            const item = items.find(i => i.levelName === record.level) || items[0];
            setCommandModal({
                open: true,
                title: `启动命令 - ${record.cluster} / ${record.levelName || record.level}`,
                command: item?.command || '',
            });
        } catch (error) {
            message.warning(error.response?.data?.msg || '获取启动命令失败');
        } finally {
            setActing('');
        }
    };

    const copyCommand = async () => {
        try {
            await navigator.clipboard.writeText(commandModal.command || '');
            message.success('已复制启动命令');
        } catch {
            message.warning('复制失败，请手动复制');
        }
    };

    const columns = [
        {
            title: '存档',
            dataIndex: 'cluster',
            key: 'cluster',
            width: 160,
            render: value => <Typography.Text strong>{value || '-'}</Typography.Text>,
        },
        {
            title: '世界',
            dataIndex: 'levelName',
            key: 'levelName',
            width: 200,
            render: (value, record) => <Space size={6} wrap>
                <span>{value || record.level || '-'}</span>
                {record.level && record.level !== value && (
                    <Typography.Text type="secondary" style={{fontSize: 12}}>({record.level})</Typography.Text>
                )}
                {record.isMaster && <Tag color="blue">主世界</Tag>}
            </Space>,
        },
        {
            title: 'PID',
            dataIndex: 'pid',
            key: 'pid',
            width: 110,
            render: (value, record) => {
                const pids = record.pids && record.pids.length > 0 ? record.pids : [value].filter(Boolean);
                return <Space size={4} wrap>
                    {pids.map(pid => <Tag key={pid}>{pid}</Tag>)}
                </Space>;
            },
        },
        {
            title: 'CPU',
            key: 'cpu',
            width: 90,
            render: (_, record) => record.ps?.cpuUage ? `${record.ps.cpuUage}%` : '-',
        },
        {
            title: '内存',
            key: 'mem',
            width: 150,
            render: (_, record) => {
                const mem = record.ps?.memUage ? `${record.ps.memUage}%` : '-';
                const rss = formatMemory(record.ps?.RSS);
                return rss === '-' ? mem : `${mem}（${rss}）`;
            },
        },
        {
            title: '启动时间',
            dataIndex: 'startTime',
            key: 'startTime',
            width: 180,
            render: value => formatStartTime(value),
        },
        {
            title: '操作',
            key: 'actions',
            width: 240,
            render: (_, record) => <Space size={6} wrap>
                <Button
                    size="small"
                    loading={acting === `${rowKeyOf(record)}-command`}
                    onClick={() => void viewCommand(record)}
                >启动命令</Button>
                <Popconfirm
                    title={`确认重启 ${record.cluster} / ${record.levelName || record.level}？`}
                    onConfirm={() => runAction(record, 'restart')}
                >
                    <Button
                        size="small"
                        loading={acting === `${rowKeyOf(record)}-restart`}
                    >重启</Button>
                </Popconfirm>
                <Popconfirm
                    title={`确认停止 ${record.cluster} / ${record.levelName || record.level}？`}
                    onConfirm={() => runAction(record, 'stop')}
                >
                    <Button
                        size="small"
                        danger
                        loading={acting === `${rowKeyOf(record)}-stop`}
                    >停止</Button>
                </Popconfirm>
            </Space>,
        },
    ];

    return (
        <>
            <Card
                title={<Space size={8} wrap>
                    <span>运行中的世界</span>
                    <Tag color={list.length > 0 ? 'green' : 'default'}>共 {list.length} 个</Tag>
                </Space>}
                extra={
                    <Space size={12} wrap>
                        {updatedAt && <Typography.Text type="secondary" style={{fontSize: 12}}>更新于 {updatedAt}</Typography.Text>}
                        <Space size={6}>
                            <span style={{fontSize: 12}}>自动刷新</span>
                            <Switch size="small" checked={auto} onChange={setAuto}/>
                        </Space>
                        <Button icon={<ReloadOutlined/>} loading={loading} onClick={() => void load()}>刷新</Button>
                    </Space>
                }
            >
                <Table
                    rowKey={record => `${record.cluster}-${record.level}-${record.pid}`}
                    columns={columns}
                    dataSource={list}
                    loading={loading}
                    pagination={false}
                    size="middle"
                    scroll={{x: 1100}}
                    locale={{emptyText: <Empty description="当前没有正在运行的世界"/>}}
                />
            </Card>
            <Modal
                title={commandModal.title}
                open={commandModal.open}
                onCancel={() => setCommandModal(current => ({...current, open: false}))}
                footer={[
                    <Button key="copy" type="primary" onClick={() => void copyCommand()}>复制命令</Button>,
                    <Button key="close" onClick={() => setCommandModal(current => ({...current, open: false}))}>关闭</Button>,
                ]}
                width={760}
            >
                <pre style={{
                    whiteSpace: 'pre-wrap',
                    wordBreak: 'break-all',
                    margin: 0,
                    padding: 12,
                    borderRadius: 8,
                    background: 'rgba(127,127,127,.08)',
                    fontFamily: 'monospace',
                    fontSize: 12,
                    lineHeight: 1.6,
                }}>{commandModal.command || '暂无启动命令'}</pre>
            </Modal>
        </>
    );
}
