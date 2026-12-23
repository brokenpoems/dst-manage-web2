import React, {useMemo, useState} from 'react';
import {Button, Card, Input, Space, Typography, Upload, message} from 'antd';
import {
    DeleteOutlined,
    DownloadOutlined,
    PlusOutlined,
    SearchOutlined,
    SortAscendingOutlined,
    SortDescendingOutlined,
    UploadOutlined
} from '@ant-design/icons';

function parseLines(text) {
    return (text || '').split(/\r?\n/).map(item => item.trim()).filter(Boolean);
}

export default function NameListEditor({
    title,
    value,
    onChange,
    onSave,
    saving = false,
    tips = '',
    minHeight = 200,
}) {
    const lines = useMemo(() => parseLines(value), [value]);
    const [directText, setDirectText] = useState('');
    const [batchText, setBatchText] = useState('');
    const [searchText, setSearchText] = useState('');
    const [sortOrder, setSortOrder] = useState(null);

    const commit = (nextLines) => onChange(nextLines.join('\n'));

    const handleDirectAdd = () => {
        const kuid = directText.trim();
        if (!kuid) {
            message.warning('请输入 KuID');
            return;
        }
        if (lines.includes(kuid)) {
            message.warning('该 KuID 已存在');
            return;
        }
        commit([...lines, kuid]);
        setDirectText('');
        message.success('已添加 1 条');
    };

    const handleBatchAdd = () => {
        const batchLines = parseLines(batchText);
        if (batchLines.length === 0) {
            message.warning('请粘贴 KuID 列表');
            return;
        }
        const merged = [...lines];
        let added = 0;
        batchLines.forEach(item => {
            if (!merged.includes(item)) {
                merged.push(item);
                added += 1;
            }
        });
        if (added > 0) commit(merged);
        setBatchText('');
        message.success(`已添加 ${added} 条${added < batchLines.length ? `，跳过重复 ${batchLines.length - added} 条` : ''}`);
    };

    const handleBeforeUpload = (file) => {
        const reader = new FileReader();
        reader.onload = event => {
            const fileLines = parseLines(String(event.target?.result || ''));
            if (fileLines.length === 0) {
                message.warning('文件中没有有效的 KuID');
                return;
            }
            const merged = [...lines];
            let added = 0;
            fileLines.forEach(item => {
                if (!merged.includes(item)) {
                    merged.push(item);
                    added += 1;
                }
            });
            if (added > 0) commit(merged);
            message.success(`已从文件添加 ${added} 条${added < fileLines.length ? `，跳过重复 ${fileLines.length - added} 条` : ''}`);
        };
        reader.readAsText(file);
        return false;
    };

    const handleExport = () => {
        const blob = new Blob([lines.join('\n')], {type: 'text/plain;charset=utf-8'});
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${title || 'namelist'}.txt`;
        a.click();
        URL.revokeObjectURL(url);
        message.success(`已导出 ${lines.length} 条`);
    };

    const handleSort = () => {
        const nextOrder = sortOrder === 'asc' ? 'desc' : 'asc';
        const sorted = [...lines].sort((a, b) =>
            nextOrder === 'asc' ? a.localeCompare(b) : b.localeCompare(a)
        );
        setSortOrder(nextOrder);
        commit(sorted);
    };

    const keyword = searchText.trim().toLowerCase();
    const visibleRows = lines
        .map((line, index) => ({line, index}))
        .filter(({line}) => !keyword || line.toLowerCase().includes(keyword));

    const updateAt = (index, nextValue) => {
        const next = [...lines];
        next[index] = nextValue;
        commit(next);
    };

    const removeAt = (index) => {
        commit(lines.filter((_, idx) => idx !== index));
    };

    return <div>
        <Typography.Title level={4} style={{margin: 0}}>{title}</Typography.Title>
        {tips && <Typography.Paragraph type="secondary" style={{marginTop: 8, marginBottom: 8}}>
            {tips}
        </Typography.Paragraph>}
        <Space wrap size={12} style={{marginBottom: 12}}>
            {onSave && <Button type="primary" loading={saving} onClick={onSave}>保存</Button>}
            <Upload accept={'.txt'} beforeUpload={handleBeforeUpload} showUploadList={false}>
                <Button icon={<UploadOutlined/>}>选择文件</Button>
            </Upload>
            <Button icon={<DownloadOutlined/>} onClick={handleExport}>导出文件</Button>
        </Space>
        <Space wrap size={8} style={{marginBottom: 12}}>
            <Input
                value={directText}
                onChange={e => setDirectText(e.target.value)}
                onPressEnter={handleDirectAdd}
                placeholder={`输入 ${title.replace('列表', '')}（回车快速添加）`}
                style={{width: 280}}
                allowClear
            />
            <Button type="primary" icon={<PlusOutlined/>} onClick={handleDirectAdd}>添加</Button>
        </Space>
        <Card
            size="small"
            title={<div style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 12,
                flexWrap: 'wrap',
            }}>
                <span>{title}（{visibleRows.length} / {lines.length}）</span>
                <Space size={8}>
                    <Input
                        placeholder="搜索 KuID"
                        prefix={<SearchOutlined/>}
                        value={searchText}
                        onChange={e => setSearchText(e.target.value)}
                        style={{width: 200}}
                        allowClear
                    />
                    <Button
                        icon={sortOrder === 'asc' ? <SortAscendingOutlined/> : <SortDescendingOutlined/>}
                        onClick={handleSort}
                    >
                        {sortOrder === 'asc' ? '升序' : '降序'}
                    </Button>
                </Space>
            </div>}
        >
            <div className="scrollbar" style={{height: `max(${minHeight}px, 240px)`, minHeight: minHeight, overflowY: 'auto'}}>
                {visibleRows.length === 0
                    ? <div style={{textAlign: 'center', padding: 20, color: '#999'}}>
                        {keyword ? '没有匹配的 KuID' : '暂无 KuID'}
                    </div>
                    : visibleRows.map(({line, index}) => <div
                        key={index}
                        style={{display: 'flex', alignItems: 'center', padding: '6px 0'}}
                    >
                        <Input
                            value={line}
                            onChange={e => updateAt(index, e.target.value)}
                            placeholder="请输入 KuID"
                            style={{flex: 1}}
                        />
                        <Button
                            type="text"
                            danger
                            icon={<DeleteOutlined/>}
                            onClick={() => removeAt(index)}
                            style={{marginLeft: 8}}
                        >删除</Button>
                    </div>)}
            </div>
            <div style={{borderTop: '1px solid rgba(128, 128, 128, 0.25)', marginTop: 12, paddingTop: 12}}>
                <Typography.Title level={5} style={{margin: 0, paddingBottom: 8}}>批量粘贴添加</Typography.Title>
                <Input.TextArea
                    value={batchText}
                    onChange={e => setBatchText(e.target.value)}
                    placeholder="每行一个 KuID"
                    rows={4}
                    style={{marginBottom: 8}}
                />
                <Button type="primary" icon={<PlusOutlined/>} onClick={handleBatchAdd}>解析并添加</Button>
            </div>
        </Card>
    </div>;
}
