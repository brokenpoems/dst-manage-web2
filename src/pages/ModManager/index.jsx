import {useState} from "react";
import {Tabs} from "antd";
import {useTranslation} from "react-i18next";
import LocalMods from "./LocalMods.jsx";
import Collections from "./Collections.jsx";
import AutoModUpdate from "../System/AutoModUpdate/index.jsx";
import Workshop from "../Mod/Workshop/index.jsx";
import SubscribeTasks from "./SubscribeTasks.jsx";

export default function ModManager() {
    const {t} = useTranslation();
    const [refreshKey, setRefreshKey] = useState(0);
    const [activeKey, setActiveKey] = useState('1');

    const items = [
        {
            key: '1',
            label: '本地模组',
            children: <LocalMods key={refreshKey}/>,
        },
        {
            key: '2',
            label: t('mod.Subscribe'),
            children: <Workshop addModList={() => setRefreshKey(key => key + 1)} authors={new Map()}/>,
        },
        {
            key: '3',
            label: '合集订阅',
            children: <iframe
                src="/api/collection/page?embed=1"
                title="合集订阅"
                style={{width: '100%', height: 'calc(100vh - 220px)', minHeight: '560px', border: 0}}
            />,
        },
        {
            key: '4',
            label: '合集管理',
            children: <Collections/>,
        },
        {
            key: '5',
            label: '订阅任务',
            children: <SubscribeTasks/>,
        },
        {
            key: '6',
            label: '自动mod更新',
            children: <AutoModUpdate/>,
        },
    ];

    return <Tabs
        activeKey={activeKey}
        onChange={setActiveKey}
        destroyInactiveTabPane
        items={items}
    />;
}
