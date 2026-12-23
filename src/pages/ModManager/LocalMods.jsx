import {useEffect, useState} from "react";
import {Button, Card, Col, Empty, message, Modal, Popconfirm, Row, Skeleton, Space, Tag, Typography} from "antd";
import {useNavigate} from "react-router-dom";
import {useTranslation} from "react-i18next";
import i18n from "i18next";
import {
    deleteModInfo,
    getModInfoFileApi,
    getMyModInfoList,
    updateModApi,
    updateModinfosApi
} from "../../api/modApi.jsx";
import ModThumbnail from "../Mod/ModThumbnail.jsx";

function getSelectedCluster() {
    const match = document.cookie.match(/(?:^|;\s*)dst_selected_cluster=([^;]*)/);
    return match ? decodeURIComponent(match[1]) : '';
}

export default function LocalMods() {
    const {t} = useTranslation();
    const navigate = useNavigate();
    const cluster = getSelectedCluster();
    const [mods, setMods] = useState([]);
    const [loading, setLoading] = useState(true);
    const [updatingAll, setUpdatingAll] = useState(false);
    const [viewingMod, setViewingMod] = useState(null);
    const [viewingDetail, setViewingDetail] = useState(null);
    const [viewingLoading, setViewingLoading] = useState(false);

    async function loadMods() {
        setLoading(true);
        try {
            const resp = await getMyModInfoList(cluster);
            if (resp?.code === 200) {
                setMods(resp.data || []);
            } else {
                message.warning(resp?.msg || t('mod.fetch.error'));
            }
        } catch {
            message.warning(t('mod.fetch.error'));
        } finally {
            setLoading(false);
        }
    }

    useEffect(() => {
        loadMods();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [cluster]);

    async function updateOne(modid) {
        try {
            const resp = await updateModApi(cluster, modid, i18n.language);
            if (resp?.code === 200) {
                message.success(t('mod.update.ok'));
                await loadMods();
            } else {
                message.warning(resp?.msg || t('mod.update.error'));
            }
        } catch {
            message.warning(t('mod.update.error'));
        }
    }

    async function removeOne(modid) {
        try {
            const resp = await deleteModInfo(cluster, modid);
            if (resp?.code === 200) {
                message.success(t('mod.delete.ok'));
                setMods(current => current.filter(mod => String(mod.modid) !== String(modid)));
            } else {
                message.warning(resp?.msg || t('mod.delete.error'));
            }
        } catch {
            message.warning(t('mod.delete.error'));
        }
    }

    async function updateAll() {
        setUpdatingAll(true);
        try {
            const resp = await updateModinfosApi(i18n.language);
            if (resp?.code === 200) {
                message.success(t('mod.update.ok'));
                await loadMods();
            } else {
                message.warning(resp?.msg || t('mod.update.error'));
            }
        } catch {
            message.warning(t('mod.update.error'));
        } finally {
            setUpdatingAll(false);
        }
    }

    async function openView(mod) {
        setViewingMod(mod);
        setViewingDetail(mod);
        setViewingLoading(true);
        try {
            const resp = await getModInfoFileApi(cluster, mod.modid);
            if (resp?.code === 200 && resp.data) {
                setViewingDetail(resp.data);
            } else {
                message.warning(resp?.msg || '获取模组详情失败');
            }
        } catch {
            message.warning('获取模组详情失败');
        } finally {
            setViewingLoading(false);
        }
    }

    function parseModConfig(detail) {
        const raw = detail?.mod_config;
        if (!raw) return null;
        if (typeof raw === 'object') return raw;
        try {
            return JSON.parse(raw);
        } catch {
            return null;
        }
    }

    const configOptions = parseModConfig(viewingDetail)?.configuration_options || [];

    return <div>
        <Space style={{marginBottom: 16}} wrap>
            <Button onClick={loadMods} loading={loading}>{t('backup.refresh')}</Button>
            <Popconfirm title={t('mod.update.confirm.title')} onConfirm={updateAll}>
                <Button type="primary" loading={updatingAll}>{t('mod.update.all')}</Button>
            </Popconfirm>
            <Button onClick={() => navigate('/mod/add/local')}>上传自定义模组配置</Button>
        </Space>

        {loading && !mods.length
            ? <Skeleton active/>
            : mods.length === 0
                ? <Empty description="暂无本地模组"/>
                : <Row gutter={[16, 16]}>
                    {mods.map(mod => <Col key={mod.modid} xs={24} sm={12} lg={8} xxl={6}>
                        <Card size="small">
                            <Space align="start" style={{width: '100%'}}>
                                <ModThumbnail src={mod.img}/>
                                <div style={{minWidth: 0, flex: 1}}>
                                    <div style={{fontWeight: 600, wordBreak: 'break-all'}}>
                                        {mod.name || mod.modid}
                                        {String(mod.update) === 'True' &&
                                            <Tag color="warning" style={{marginInlineStart: 6}}>可更新</Tag>}
                                    </div>
                                    <Typography.Text type="secondary" style={{fontSize: 12}}>
                                        ID: {mod.modid}
                                    </Typography.Text>
                                    <div style={{marginTop: 8}}>
                                        <Space size={8} wrap>
                                            <Button size="small" onClick={() => openView(mod)}>
                                                查看
                                            </Button>
                                            <Button size="small" onClick={() => updateOne(mod.modid)}>
                                                {t('mod.update')}
                                            </Button>
                                            <Popconfirm
                                                title="确认删除该模组？"
                                                description="仅从面板本地模组列表移除，不会影响已保存的世界配置"
                                                onConfirm={() => removeOne(mod.modid)}
                                            >
                                                <Button size="small" danger>{t('mod.delete')}</Button>
                                            </Popconfirm>
                                        </Space>
                                    </div>
                                </div>
                            </Space>
                        </Card>
                    </Col>)}
                </Row>}

        <Modal
            open={!!viewingMod}
            title={viewingDetail?.name || viewingMod?.name || viewingMod?.modid || '模组详情'}
            width={820}
            footer={null}
            onCancel={() => {
                setViewingMod(null);
                setViewingDetail(null);
            }}
            destroyOnClose
        >
            {viewingLoading && !viewingDetail?.mod_config
                ? <Skeleton active/>
                : <div style={{maxHeight: '68vh', overflowY: 'auto', paddingRight: 4}}>
                    <Space align="start" style={{width: '100%'}}>
                        <ModThumbnail src={viewingDetail?.img || viewingMod?.img}/>
                        <div style={{minWidth: 0, flex: 1}}>
                            <div style={{fontWeight: 600, wordBreak: 'break-all'}}>
                                {viewingDetail?.name || viewingMod?.name || viewingMod?.modid}
                            </div>
                            <Typography.Text type="secondary" style={{fontSize: 12, display: 'block', marginTop: 4}}>
                                ID: {viewingDetail?.modid || viewingMod?.modid}
                                {(viewingDetail?.v || viewingDetail?.version || viewingMod?.v)
                                    ? ` · 版本 ${viewingDetail?.v || viewingDetail?.version || viewingMod?.v}` : ''}
                            </Typography.Text>
                            {(viewingDetail?.auth || viewingDetail?.author) &&
                                <Typography.Text type="secondary" style={{fontSize: 12, display: 'block', marginTop: 2}}>
                                    作者：{viewingDetail?.auth || viewingDetail?.author}
                                </Typography.Text>}
                            {viewingDetail?.description && <Typography.Paragraph
                                style={{marginTop: 10, marginBottom: 0, whiteSpace: 'pre-wrap', fontSize: 13}}
                                ellipsis={{rows: 4, expandable: true, symbol: '展开'}}
                            >{viewingDetail.description}</Typography.Paragraph>}
                        </div>
                    </Space>

                    <div style={{marginTop: 16}}>
                        <Typography.Text strong>模组配置选项</Typography.Text>
                        <Typography.Text type="secondary" style={{marginInlineStart: 8, fontSize: 12}}>
                            以下为该模组 modinfo.lua 中定义的默认配置项
                        </Typography.Text>
                        {configOptions.length === 0
                            ? <Empty style={{marginTop: 8}} description={viewingLoading ? '加载中...' : '该模组没有可配置选项'} image={Empty.PRESENTED_IMAGE_SIMPLE}/>
                            : <div style={{marginTop: 10, border: '1px solid rgba(128,128,128,0.18)', borderRadius: 8, overflow: 'hidden'}}>
                                {configOptions.map((item, index) => {
                                    const name = item?.name || `option_${index}`;
                                    const isSection = !Array.isArray(item?.options) || item.options.length === 0;
                                    if (isSection) {
                                        return <div key={name} style={{
                                            padding: '8px 12px',
                                            background: 'rgba(128,128,128,0.08)',
                                            fontWeight: 600,
                                            wordBreak: 'break-all'
                                        }}>
                                            {item?.label || item?.description || name}
                                        </div>;
                                    }
                                    const options = item.options || [];
                                    const defaultOption = options.find(opt => String(opt?.data) === String(item?.default));
                                    const defaultLabel = defaultOption?.description ?? String(item?.default ?? '');
                                    return <div key={name} style={{
                                        display: 'flex',
                                        justifyContent: 'space-between',
                                        alignItems: 'flex-start',
                                        gap: 12,
                                        padding: '8px 12px',
                                        borderTop: '1px solid rgba(128,128,128,0.12)'
                                    }}>
                                        <div style={{minWidth: 0, flex: 1}}>
                                            <div style={{wordBreak: 'break-all'}}>{item?.label || item?.description || name}</div>
                                            {item?.hover && <Typography.Text type="secondary" style={{fontSize: 12}}>
                                                {item.hover}
                                            </Typography.Text>}
                                        </div>
                                        <div style={{textAlign: 'right', flexShrink: 0, maxWidth: '45%'}}>
                                            <Tag color="blue" style={{whiteSpace: 'normal', marginInlineEnd: 0}}>
                                                默认：{defaultLabel}
                                            </Tag>
                                            {options.length > 1 && <Typography.Text type="secondary" style={{fontSize: 12, display: 'block', marginTop: 4}}>
                                                可选：{options.map(opt => opt?.description ?? String(opt?.data)).join(' / ')}
                                            </Typography.Text>}
                                        </div>
                                    </div>;
                                })}
                            </div>}
                    </div>
                </div>}
        </Modal>
    </div>;
}
