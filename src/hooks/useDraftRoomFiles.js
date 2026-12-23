import {useEffect, useRef, useState} from 'react';
import {message} from 'antd';
import {parseClusterIniApi, renderClusterIniApi} from '../api/worldTemplateApi.jsx';

export default function useDraftRoomFiles({
    cluster,
    onApplyCluster,
    tokenText,
    onTokenChange,
    adminText,
    onAdminChange,
    whiteText,
    onWhiteChange,
    blackText,
    onBlackChange,
}) {
    const [rawCluster, setRawCluster] = useState('');
    const [rawLoading, setRawLoading] = useState(false);
    const [rawSaving, setRawSaving] = useState(false);
    const loadedRef = useRef(false);

    useEffect(() => {
        loadedRef.current = false;
    }, [cluster]);

    const loadRawCluster = async () => {
        setRawLoading(true);
        try {
            const resp = await renderClusterIniApi(cluster || {});
            if (resp?.code === 200) {
                setRawCluster(resp.data || '');
                loadedRef.current = true;
            } else {
                message.warning(resp?.msg || '生成 cluster.ini 内容失败');
            }
        } catch (error) {
            message.warning(error?.response?.data?.msg || error?.message || '生成 cluster.ini 内容失败');
        } finally {
            setRawLoading(false);
        }
    };

    const handleEnterEdit = async () => {
        if (loadedRef.current) return;
        await loadRawCluster();
    };

    const handleRefresh = async () => {
        loadedRef.current = false;
        await loadRawCluster();
    };

    const handleApplyCluster = async () => {
        setRawSaving(true);
        try {
            const resp = await parseClusterIniApi(rawCluster || '');
            if (resp?.code === 200 && resp.data) {
                onApplyCluster?.(resp.data);
                loadedRef.current = false;
                message.success('已应用 cluster.ini 修改');
            } else {
                message.warning(resp?.msg || 'cluster.ini 解析失败');
            }
        } catch (error) {
            message.warning(error?.response?.data?.msg || error?.message || 'cluster.ini 解析失败');
        } finally {
            setRawSaving(false);
        }
    };

    return {
        handleEnterEdit,
        files: [
            {
                key: 'cluster.ini',
                fileName: 'cluster.ini',
                value: rawCluster,
                onChange: setRawCluster,
                loading: rawLoading,
                saving: rawSaving,
                onRefresh: handleRefresh,
                onSave: handleApplyCluster,
                saveText: '应用修改',
                language: 'ini',
            },
            ...(onTokenChange ? [{
                key: 'cluster_token.txt',
                fileName: 'cluster_token.txt',
                value: tokenText ?? '',
                onChange: onTokenChange,
                language: 'plaintext',
            }] : []),
            {
                key: 'adminlist.txt',
                fileName: 'adminlist.txt',
                value: adminText,
                onChange: onAdminChange,
                language: 'plaintext',
            },
            {
                key: 'whitelist.txt',
                fileName: 'whitelist.txt',
                value: whiteText,
                onChange: onWhiteChange,
                language: 'plaintext',
            },
            {
                key: 'blacklist.txt',
                fileName: 'blacklist.txt',
                value: blackText,
                onChange: onBlackChange,
                language: 'plaintext',
            },
        ],
    };
}
