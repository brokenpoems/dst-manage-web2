import React, {useState} from "react";

import {Tabs} from "antd";
import {useTranslation} from "react-i18next";
import DstConfigSetting from "./DstConfigSetting/index.jsx";
import AutoGameUpdate from "./AutoGameUpdate/index.jsx";
import ThemeSetting from "./ThemeSetting/index";
import FlPatch from "../FlPatch";


const System = () => {

    const {t} = useTranslation()

    const [activeTab, setActiveTab] = useState('1');
    const items = [
        {
            key: '1',
            label: t('setting.dstConfig'),
            children: <DstConfigSetting/>,
        },
        {
            key: '2',
            label: t('setting.autoGameUpdate'),
            children: <AutoGameUpdate/>,
        },
        {
            key: '3',
            label: t('setting.theme'),
            children: <ThemeSetting />,
        },
        {
            key: '4',
            label: 'LuaJIT 加速（全局安装）',
            children: <iframe
                src="/api/luajit/page"
                title="LuaJIT 加速"
                style={{width: '100%', height: 'calc(100vh - 220px)', minHeight: '560px', border: 0}}
            />,
        },
        {
            key: '5',
            label: 'FL 性能补丁（全局安装）',
            children: <FlPatch globalInstall/>,
        },
    ];
    return (
        <Tabs activeKey={activeTab} onChange={setActiveTab} items={items}/>

    )
}

export default System