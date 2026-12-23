import {Space} from "antd";
import React from "react";
import CreateBackUpBtn from "./CreateBackUpBtn.jsx";
import ArchiveList from "./ArchiveList";
import DstMapReviewer from "./DstMapReviewer.jsx";
import LevelToolbar from "./LevelToolbar.jsx";

export default () => {

    return (
        <>
            <Space size={8} wrap style={{marginBottom: 12}}>
                <CreateBackUpBtn/>
                <ArchiveList/>
                <DstMapReviewer/>
            </Space>
            <div style={{marginBottom: 12}}>
                <LevelToolbar/>
            </div>
        </>
    )
}
