import {useEffect, useState} from 'react';
import {Button, message, Popconfirm, Space, Table, Tag, Typography} from 'antd';
import {ReloadOutlined} from '@ant-design/icons';

export default function ArchiveSelect() {
    const [clusters, setClusters] = useState<any[]>([])
    const [current, setCurrent] = useState('')
    const [loading, setLoading] = useState(false)
    const [uploading, setUploading] = useState(false)

    const loadClusters = () => {
        setLoading(true)
        return fetch('/api/cluster/list', {credentials: 'same-origin', cache: 'no-store'})
            .then(resp => resp.json())
            .then(data => {
                if (!data || data.code !== 200 || !data.data) return
                setClusters(data.data.clusters || [])
                setCurrent(data.data.current_cluster || '')
            })
            .catch(() => message.warning('获取存档列表失败'))
            .finally(() => setLoading(false))
    }

    useEffect(() => {
        void loadClusters()
    }, [])

    const switchArchive = (name: string) => {
        if (!name || name === current) return
        document.cookie = 'dst_selected_cluster=' + encodeURIComponent(name) + '; path=/; max-age=31536000; SameSite=Lax'
        location.reload()
    }

    const deleteArchive = (name: string) => {
        if (!name || name === current) return
        fetch('/api/cluster/delete', {
            method: 'POST',
            credentials: 'same-origin',
            cache: 'no-store',
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify({cluster: name}),
        })
            .then(resp => resp.json())
            .then(data => {
                if (data && data.code === 200) {
                    message.success('已删除存档：' + name)
                    void loadClusters()
                } else {
                    message.warning((data && data.msg) || '删除存档失败')
                }
            })
            .catch(() => message.warning('删除存档失败'))
    }

    const uploadArchive = () => {
        const input = document.createElement('input')
        input.type = 'file'
        input.accept = '.zip,application/zip'
        input.onchange = () => {
            const file = input.files && input.files[0]
            if (!file) return
            const archiveName = window.prompt('新存档目录名（可选，留空自动命名）', '')
            if (archiveName === null) return
            const name = archiveName.trim()
            const fd = new FormData()
            fd.append('file', file)
            if (name) fd.append('cluster', name)
            setUploading(true)
            fetch('/api/cluster/archive/upload', {method: 'POST', credentials: 'same-origin', cache: 'no-store', body: fd})
                .then(resp => resp.json())
                .then(data => {
                    if (data && data.code === 200) {
                        const created = (data.data && data.data.cluster) || ''
                        message.success('已新建存档：' + created + '，可在表格中点击「切换存档」切换')
                        void loadClusters()
                    } else {
                        message.warning((data && data.msg) || '上传存档失败')
                    }
                })
                .catch(() => message.warning('上传存档失败'))
                .finally(() => setUploading(false))
        }
        input.click()
    }

    const columns = [
        {
            title: '存档名称',
            dataIndex: 'name',
            key: 'name',
            render: (name: string, record: any) => <Space size={8}>
                <Typography.Text strong>{name}</Typography.Text>
                {(record.current || name === current) && <Tag color="blue" style={{marginInlineEnd: 0}}>当前存档</Tag>}
            </Space>,
        },
        {
            title: '房间名称',
            dataIndex: 'room_name',
            key: 'room_name',
            render: (value: string) => value || '-',
        },
        {
            title: '操作',
            key: 'actions',
            width: 190,
            render: (_: any, record: any) => {
                const isCurrent = record.current || record.name === current
                if (isCurrent) {
                    return <Button size="small" disabled>当前使用中</Button>
                }
                return <Space size={6}>
                    <Button size="small" type="primary" onClick={() => switchArchive(record.name)}>切换存档</Button>
                    <Popconfirm
                        title={`确认删除存档「${record.name}」？`}
                        description="将删除该存档目录且不可恢复"
                        okText="删除"
                        cancelText="取消"
                        onConfirm={() => deleteArchive(record.name)}
                    >
                        <Button size="small" danger>删除</Button>
                    </Popconfirm>
                </Space>
            },
        },
    ]

    return (
        <div style={{display: 'flex', flexDirection: 'column', gap: 12}}>
            <Space size={8} wrap>
                <Button icon={<ReloadOutlined/>} loading={loading} onClick={() => void loadClusters()}>刷新</Button>
                <Button loading={uploading} onClick={uploadArchive}>上传存档</Button>
                <Typography.Text type="secondary" style={{fontSize: 12}}>
                    当前存档：{current || '-'}
                </Typography.Text>
            </Space>
            <Table
                rowKey="name"
                size="small"
                loading={loading}
                columns={columns}
                dataSource={clusters}
                pagination={false}
                locale={{emptyText: '暂无存档'}}
            />
        </div>
    )
}
